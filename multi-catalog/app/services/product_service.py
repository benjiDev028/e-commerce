import json
import uuid
from decimal import Decimal
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from urllib.parse import urlparse

from app.db.models.product import Product
from app.db.models.product_image import ProductImage
from app.services.variant_rules import MAX_PRODUCT_IMAGES, check_image_option
from app.db.schemas.product import (
    CategoryRef,
    ImageInput,
    PresignRequest,
    PresignResponse,
    ProductCreate,
    ProductDeleteResponse,
    ProductDetail,
    ProductImageRead,
    ProductImagesCreate,
    ProductListItem,
    ProductListResponse,
    ProductOwnerItem,
    ProductOwnerListResponse,
    ProductRead,
    ProductUpdate,
    ProductVariantRead,
)
from app.enums.currency import Currency
from app.enums.product_status import ProductStatus
from app.repositories.product_repository import ProductRepository
from app.core.clients.tenant_client import get_tenant_for_owner, get_tenant_public, get_notification_contact
from app.core.notification_client import NotificationClient
from app.core import fee_rates
from app.core.cache import get_redis
from app.services.pricing import seller_price_floor
from app.core.config import settings
from fastapi import UploadFile
from app.core.storage.local import delete_file, save_upload
from app.services.variant_rules import validate_variants
from app.core.logging import get_logger

logger = get_logger("product_service")

_TENANT_CACHE_TTL = 300   # 5 min pour un tenant actif
_TENANT_MISS_TTL = 60     # 1 min pour un tenant absent/inactif


class ProductService:
    def __init__(self, db: AsyncSession):
        self.repo = ProductRepository(db)
        self.notifications = NotificationClient()

    # ------------------------------------------------------------------
    # HELPERS
    # ------------------------------------------------------------------

    async def _send_stock_alert(self, product: Product, alert_type: str) -> None:
        """Best-effort : une alerte stock bas/rupture ne doit jamais faire échouer l'édition."""
        try:
            contact = await get_notification_contact(product.tenant_id)
            if not contact or not contact.get("owner_email"):
                return
            payload = {
                "product_id": str(product.id),
                "title": product.title,
                "tenant_id": product.tenant_id,
                "stock": product.stock,
                "threshold": product.low_stock_threshold,
            }
            if alert_type == "out_of_stock":
                await self.notifications.send_out_of_stock_alert(
                    product=payload,
                    owner_email=contact.get("owner_email"),
                    owner_name=None,
                    tenant_name=contact.get("tenant_name"),
                )
            else:
                await self.notifications.send_low_stock_alert(
                    product=payload,
                    owner_email=contact.get("owner_email"),
                    owner_name=None,
                    tenant_name=contact.get("tenant_name"),
                )
        except Exception as exc:  # noqa: BLE001
            logger.error(f"stock_alert_failed product_id={product.id} error={exc}")

    async def _get_verified_tenant(self, current_user: dict) -> dict:
        """Appelle le tenant service ET vérifie localement que le tenant appartient bien au user courant."""
        tenant = await get_tenant_for_owner(current_user["token"])
        if str(tenant.get("user_id")) != str(current_user["user_id"]):
            logger.error(
                f"SECURITY tenant_ownership_mismatch "
                f"user_id={current_user['user_id']} "
                f"tenant_user_id={tenant.get('user_id')}"
            )
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Vous n'avez pas l'autorisation d'effectuer cette action.")
        return tenant

    # ------------------------------------------------------------------
    # POST /products
    # ------------------------------------------------------------------

    async def create_product(self, data: ProductCreate, current_user: dict) -> ProductRead:
        tenant = await self._get_verified_tenant(current_user)
        tenant_id: int = tenant["id"]
        tenant_status: str = tenant["status"]

        logger.info(f"create_product tenant_id={tenant_id} status={tenant_status}")

        if tenant_status != "active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cette boutique n'est pas active pour le moment.",
            )

        category = await self.repo.get_active_category(data.category_id)
        if not category:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cette catégorie n'existe pas ou n'est plus active.",
            )

        has_variants = bool(data.variants)
        effective_stock = (
            sum(v.stock for v in data.variants) if has_variants else data.stock
        )

        # Attributs : snapshot depuis la catégorie si non fourni dans le payload
        if data.attributes:
            attrs_snapshot = [a.model_dump() for a in data.attributes]
        else:
            cat_attrs = await self.repo.get_category_attributes(data.category_id)
            attrs_snapshot = (
                [{"name": a.name, "type": a.type, "values": a.values} for a in cat_attrs]
                if cat_attrs else None
            )

        if has_variants:
            cat_attrs = await self.repo.get_category_attributes(data.category_id)
            validate_variants(
                attrs_snapshot or [],
                [v.model_dump() for v in data.variants],
                [{"name": a.name, "values": a.values} for a in cat_attrs] if cat_attrs else None,
            )

        product = Product(
            tenant_id=tenant_id,
            category_id=data.category_id,
            title=data.title.strip(),
            description=data.description,
            price=data.price,
            currency=data.currency,
            stock=effective_stock,
            status=data.status,
            attributes=attrs_snapshot,
            low_stock_threshold=data.low_stock_threshold,
        )

        try:
            created = await self.repo.create(product)
        except (ValueError, RuntimeError) as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

        if has_variants:
            try:
                await self.repo.sync_variants(
                    created.id,
                    [v.model_dump() for v in data.variants],
                )
            except RuntimeError as e:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=str(e),
                )

        return ProductRead.model_validate(created)

    # ------------------------------------------------------------------
    # PATCH /products/{product_id}
    # ------------------------------------------------------------------

    async def update_product(
        self, product_id: uuid.UUID, data: ProductUpdate, current_user: dict
    ) -> ProductRead:
        tenant = await self._get_verified_tenant(current_user)
        tenant_id: int = tenant["id"]

        product = await self.repo.get_for_owner(product_id, tenant_id)
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        if data.price is not None:
            product.price = data.price
        if data.description is not None:
            product.description = data.description
        if data.status is not None:
            product.status = data.status
        if data.low_stock_threshold is not None:
            product.low_stock_threshold = data.low_stock_threshold

        # Sync variantes si fournies
        if data.variants is not None:
            product.attributes = (
                [a.model_dump() for a in data.attributes]
                if data.attributes is not None
                else []
            )
            variant_dicts = [v.model_dump() for v in data.variants]
            cat_attrs = await self.repo.get_category_attributes(product.category_id)
            validate_variants(
                product.attributes or [],
                variant_dicts,
                [{"name": a.name, "values": a.values} for a in cat_attrs] if cat_attrs else None,
            )
            try:
                await self.repo.sync_variants(product.id, variant_dicts)
            except RuntimeError as e:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail=str(e),
                )
            # Stock = somme des variantes
            product.stock = sum(v.stock for v in data.variants)
        elif data.stock is not None:
            product.stock = data.stock

        # Stock épuisé → forcer INACTIVE
        if product.stock == 0:
            product.status = ProductStatus.inactive

        stock_alert = ProductRepository._apply_stock_alert_flags(product)

        try:
            updated = await self.repo.update(product)
        except RuntimeError as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

        if stock_alert:
            await self._send_stock_alert(updated, stock_alert)

        return ProductRead.model_validate(updated)

    # ------------------------------------------------------------------
    # DELETE /products/{product_id}
    # ------------------------------------------------------------------

    async def delete_product(
        self, product_id: uuid.UUID, current_user: dict
    ) -> ProductDeleteResponse:
        tenant = await self._get_verified_tenant(current_user)
        product = await self.repo.get_for_owner(product_id, tenant["id"])
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        try:
            deleted = await self.repo.soft_delete(product)
        except RuntimeError as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

        return ProductDeleteResponse.model_validate(deleted)

    # ------------------------------------------------------------------
    # PATCH /products/{product_id}/images/{image_id}
    # ------------------------------------------------------------------

    async def set_image_option(
        self, product_id: uuid.UUID, image_id: uuid.UUID, option_value: str | None, current_user: dict
    ) -> ProductImageRead:
        """Rattache une photo à une valeur d'option (ex. « Rose ») ou la rend commune."""
        tenant = await self._get_verified_tenant(current_user)
        product = await self.repo.get_for_owner(product_id, tenant["id"])
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")
        image = await self.repo.get_image_by_id(image_id, product_id)
        if not image:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo introuvable.")
        image.option_value = check_image_option(product.attributes, option_value)
        await self.repo.db.commit()
        await self.repo.db.refresh(image)
        return ProductImageRead.model_validate(image)

    # ------------------------------------------------------------------
    # POST /products/{product_id}/images/upload
    # ------------------------------------------------------------------

    async def upload_images(
        self, product_id: uuid.UUID, files: list[UploadFile], current_user: dict,
        option_value: str | None = None,
    ) -> list[ProductImageRead]:
        tenant = await self._get_verified_tenant(current_user)
        product = await self.repo.get_for_owner(product_id, tenant["id"])
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")
        option_value = check_image_option(product.attributes, option_value)

        existing_orders = await self.repo.get_existing_sort_orders(product_id)
        if len(existing_orders) + len(files) > MAX_PRODUCT_IMAGES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Maximum {MAX_PRODUCT_IMAGES} images par produit ({len(existing_orders)} existantes)",
            )

        next_order = max(existing_orders, default=0) + 1
        images = []
        for i, file in enumerate(files):
            url = await save_upload(file, str(product_id))
            images.append(ProductImage(product_id=product_id, url=url, sort_order=next_order + i,
                                       option_value=option_value))

        try:
            created = await self.repo.bulk_insert_images(images)
        except (ValueError, RuntimeError) as e:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

        return [ProductImageRead.model_validate(img) for img in created]

    # ------------------------------------------------------------------
    # POST /products/{product_id}/images
    # ------------------------------------------------------------------

    async def add_images(
        self, product_id: uuid.UUID, data: ProductImagesCreate, current_user: dict
    ) -> list[ProductImageRead]:
        tenant = await self._get_verified_tenant(current_user)
        product = await self.repo.get_for_owner(product_id, tenant["id"])
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        self._validate_image_urls(data.images)

        # Unicité sort_order : existing + incoming
        existing_orders = await self.repo.get_existing_sort_orders(product_id)
        new_orders = [img.sort_order for img in data.images]

        if len(existing_orders) + len(new_orders) > MAX_PRODUCT_IMAGES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Maximum {MAX_PRODUCT_IMAGES} images par produit ({len(existing_orders)} existantes)",
            )

        if len(new_orders) != len(set(new_orders)):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Deux photos ont la même position : réorganisez-les puis réessayez.",
            )
        conflicts = existing_orders & set(new_orders)
        if conflicts:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Position de photo déjà utilisée : {sorted(conflicts)}.",
            )

        images = [
            ProductImage(product_id=product_id, url=img.url, sort_order=img.sort_order)
            for img in data.images
        ]

        try:
            created = await self.repo.bulk_insert_images(images)
        except (ValueError, RuntimeError) as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

        return [ProductImageRead.model_validate(img) for img in created]

    # ------------------------------------------------------------------
    # DELETE /products/{product_id}/images/{image_id}
    # ------------------------------------------------------------------

    async def delete_image(
        self, product_id: uuid.UUID, image_id: uuid.UUID, current_user: dict
    ) -> None:
        tenant = await self._get_verified_tenant(current_user)
        product = await self.repo.get_for_owner(product_id, tenant["id"])
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        image = await self.repo.get_image_by_id(image_id, product_id)
        if not image:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo introuvable.")

        # Bloquer uniquement si c'est la seule image d'un produit actif
        if image.sort_order == 1 and product.status == ProductStatus.active:
            existing = await self.repo.get_existing_sort_orders(product_id)
            if len(existing) <= 1:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Un produit en ligne doit garder au moins une photo : ajoutez-en une autre avant de supprimer celle-ci.",
                )

        try:
            await self.repo.delete_image_and_promote(image)
            delete_file(image.url)  # nettoyage fichier local (silencieux si S3)
        except RuntimeError as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

    def _validate_image_urls(self, images: list[ImageInput]) -> None:
        if not settings.ALLOWED_IMAGE_DOMAINS:
            return
        for img in images:
            domain = urlparse(img.url).netloc
            if not any(domain.endswith(allowed) for allowed in settings.ALLOWED_IMAGE_DOMAINS):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Adresse d'image non autorisée : {domain}.",
                )

    # ------------------------------------------------------------------
    # GET /products/{product_id}
    # ------------------------------------------------------------------

    async def get_product_detail(self, product_id: uuid.UUID) -> ProductDetail:
        row = await self.repo.get_by_id(product_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        images = await self.repo.get_images(product_id)
        variants = await self.repo.get_variants(product_id)
        size_guide = await self.repo.get_size_guide(row["category_id"])

        redis = await get_redis()
        tenant_info = await self._get_tenant_cached(row["tenant_id"], redis)
        tenant_name = tenant_info["name"] if tenant_info else f"Tenant #{row['tenant_id']}"

        main_image = images[0]["url"] if images else None

        return ProductDetail(
            id=row["id"],
            tenant_id=row["tenant_id"],
            tenant_name=tenant_name,
            category=CategoryRef(id=row["category_id"], name=row["category_name"]),
            title=row["title"],
            description=row["description"],
            price=row["price"],
            currency=row["currency"],
            stock=row["stock"],
            status=row["status"],
            low_stock_threshold=row.get("low_stock_threshold"),
            main_image=main_image,
            images=[ProductImageRead(**img) for img in images],
            attributes=row.get("attributes") or [],
            variants=[ProductVariantRead.model_validate(v) for v in variants],
            size_guide=size_guide,
            sold_count=row.get("sold_count") or 0,
            rating=row.get("rating_avg") or 0,
            review_count=row.get("review_count") or 0,
            created_at=row["created_at"],
        )

    # ------------------------------------------------------------------
    # GET /products/me
    # ------------------------------------------------------------------

    async def get_my_products(
        self,
        *,
        current_user: dict,
        status_filter: Optional[ProductStatus],
        category_id: Optional[uuid.UUID],
        page: int,
        limit: int,
    ) -> ProductOwnerListResponse:
        tenant = await self._get_verified_tenant(current_user)
        tenant_id: int = tenant["id"]

        rows, total = await self.repo.get_owner_listing(
            tenant_id=tenant_id,
            status_filter=status_filter,
            category_id=category_id,
            page=page,
            limit=limit,
        )

        data = [
            ProductOwnerItem(
                id=row["id"],
                category=CategoryRef(id=row["category_id"], name=row["category_name"]),
                title=row["title"],
                description=row["description"],
                price=row["price"],
                currency=row["currency"],
                stock=row["stock"],
                status=row["status"],
                main_image=row.get("main_image"),
                created_at=row["created_at"],
            )
            for row in rows
        ]

        return ProductOwnerListResponse(data=data, total=total, page=page, limit=limit)

    # ------------------------------------------------------------------
    # GET /products
    # ------------------------------------------------------------------

    async def get_products(
        self,
        *,
        tenant_id: Optional[int],
        category_id: Optional[uuid.UUID],
        q: Optional[str],
        min_price: Optional[Decimal],
        max_price: Optional[Decimal],
        currency: Optional[Currency],
        sort: str,
        page: int,
        limit: int,
    ) -> ProductListResponse:
        # Filtres saisis en prix CLIENT (celui affiché) → prix vendeur en base.
        rates = fee_rates.current()
        if min_price is not None:
            min_price = seller_price_floor(min_price, rates.maishapay_pct, rates.zariha_pct)
        if max_price is not None:
            max_price = seller_price_floor(max_price, rates.maishapay_pct, rates.zariha_pct)
        rows, total, approximate = await self.repo.get_listing(
            tenant_id=tenant_id,
            category_id=category_id,
            q=q,
            min_price=min_price,
            max_price=max_price,
            currency=currency,
            sort=sort,
            page=page,
            limit=limit,
        )

        # Résolution batch des tenants (cache Redis → fallback HTTP)
        unique_tenant_ids = list({r["tenant_id"] for r in rows})
        tenant_map = await self._resolve_tenants(unique_tenant_ids)

        data: list[ProductListItem] = []
        for row in rows:
            tenant_info = tenant_map.get(row["tenant_id"])
            if not tenant_info:
                if tenant_id is not None:
                    # Vue boutique spécifique : le tenant a déjà été validé par le frontend.
                    # On inclut les produits même si la résolution inter-service échoue
                    # (ex: tenant service temporairement injoignable).
                    tenant_info = {"name": f"Boutique #{row['tenant_id']}"}
                else:
                    # Listing général : exclure les produits des tenants inactifs/introuvables
                    continue

            data.append(
                ProductListItem(
                    id=row["id"],
                    tenant_id=row["tenant_id"],
                    tenant_name=tenant_info["name"],
                    category=CategoryRef(
                        id=row["category_id"],
                        name=row["category_name"],
                    ),
                    title=row["title"],
                    price=row["price"],
                    currency=row["currency"],
                    stock=row["stock"],
                    main_image=row.get("main_image"),
                    attributes=row.get("attributes") or [],
                    sold_count=row.get("sold_count") or 0,
                    rating=row.get("rating_avg") or 0,
                    review_count=row.get("review_count") or 0,
                )
            )

        return ProductListResponse(data=data, total=total, page=page, limit=limit, approximate=approximate)

    # ------------------------------------------------------------------
    # GET /products/tenant-ids
    # ------------------------------------------------------------------

    async def get_tenant_ids_by_category(self, category_name: str | None) -> list[int]:
        return await self.repo.get_tenant_ids_by_category(category_name)

    async def count_products_by_tenant_ids(self, tenant_ids: list[int]) -> list[dict]:
        return await self.repo.count_products_by_tenant_ids(tenant_ids)

    async def _resolve_tenants(self, tenant_ids: list[int]) -> dict[int, dict]:
        """Retourne un mapping tenant_id → {id, name, status} pour les tenants actifs."""
        result: dict[int, dict] = {}
        redis = await get_redis()

        for tenant_id in tenant_ids:
            info = await self._get_tenant_cached(tenant_id, redis)
            if info and info.get("status") == "active":
                result[tenant_id] = info

        return result

    async def _get_tenant_cached(self, tenant_id: int, redis) -> dict | None:
        cache_key = f"tenant:public:{tenant_id}"

        if redis:
            raw = await redis.get(cache_key)
            if raw is not None:
                return json.loads(raw)

        info = await get_tenant_public(tenant_id)

        if redis:
            ttl = _TENANT_CACHE_TTL if info else _TENANT_MISS_TTL
            await redis.set(cache_key, json.dumps(info), ex=ttl)

        return info

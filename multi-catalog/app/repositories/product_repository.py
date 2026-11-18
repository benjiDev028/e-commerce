import uuid
from decimal import Decimal
from typing import Optional

from sqlalchemy import select, delete, func, and_, asc, desc, or_, update
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.db.models.category import Category
from app.db.models.category_attribute import CategoryAttribute
from app.db.models.product import Product
from app.db.models.product_image import ProductImage
from app.db.models.product_variant import ProductVariant
from app.enums.currency import Currency
from app.enums.product_status import ProductStatus
from app.core.logging import get_logger

logger = get_logger("product_repository")

# Recherche : seuil de ressemblance (pg_trgm) pour proposer des articles proches
# quand rien ne correspond exactement (faute de frappe : « ifone » → « iphone »).
FUZZY_THRESHOLD = 0.3
_SEARCH_MAX_WORDS = 6


def _search_words(q: str) -> list[str]:
    """Mots de la recherche, sans les jokers SQL (% _) ni la ponctuation."""
    cleaned = "".join(ch if ch.isalnum() else " " for ch in q.lower())
    return [w for w in cleaned.split() if w][:_SEARCH_MAX_WORDS]

_SORT_MAP = {
    "price_asc": asc(Product.price),
    "price_desc": desc(Product.price),
    "newest": desc(Product.created_at),
    "popular": desc(Product.sold_count),
}


def _subtree_ids(root):
    """Ids d'une catégorie et de toutes ses sous-catégories (tous niveaux).
    `root` : condition sur Category qui désigne la ou les catégories de départ."""
    tree = select(Category.id).where(root, Category.deleted_at == None).cte("category_subtree", recursive=True)
    tree = tree.union_all(
        select(Category.id).where(Category.parent_id == tree.c.id, Category.deleted_at == None)
    )
    return select(tree.c.id)


class ProductRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_active_category(self, category_id: uuid.UUID) -> Category | None:
        try:
            stmt = select(Category).where(
                Category.id == category_id,
                Category.is_active == True,
                Category.deleted_at == None,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_active_category category_id={category_id}: {e}")
            raise RuntimeError("Database error while fetching category") from e

    async def create(self, product: Product) -> Product:
        try:
            self.db.add(product)
            await self.db.commit()
            await self.db.refresh(product)
            logger.info(f"Product créé id={product.id} tenant_id={product.tenant_id}")
            return product
        except IntegrityError as e:
            await self.db.rollback()
            logger.warning(f"Conflict création product: {e}")
            raise ValueError("Ce produit n'a pas pu être créé : réessayez.") from e
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create product: {e}")
            raise RuntimeError("Database error while creating product") from e

    async def get_for_owner(self, product_id: uuid.UUID, tenant_id: int) -> Product | None:
        """Retourne l'ORM Product si appartient au tenant, None sinon."""
        try:
            stmt = select(Product).where(
                Product.id == product_id,
                Product.tenant_id == tenant_id,
                Product.deleted_at == None,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_for_owner product_id={product_id} tenant_id={tenant_id}: {e}")
            raise RuntimeError("Database error while fetching product") from e

    async def update(self, product: Product) -> Product:
        try:
            await self.db.commit()
            await self.db.refresh(product)
            logger.info(f"Product mis à jour id={product.id}")
            return product
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update product id={product.id}: {e}")
            raise RuntimeError("Database error while updating product") from e

    async def soft_delete(self, product: Product) -> Product:
        from datetime import datetime, timezone
        try:
            product.status = ProductStatus.deleted
            product.deleted_at = datetime.now(timezone.utc)
            await self.db.commit()
            await self.db.refresh(product)
            logger.info(f"Product soft-deleted id={product.id} tenant_id={product.tenant_id}")
            return product
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur soft_delete product id={product.id}: {e}")
            raise RuntimeError("Database error while deleting product") from e

    async def get_by_id(self, product_id: uuid.UUID) -> dict | None:
        """Retourne le produit + nom de catégorie, None si supprimé ou introuvable."""
        try:
            stmt = (
                select(
                    Product.id,
                    Product.tenant_id,
                    Product.category_id,
                    Product.title,
                    Product.description,
                    Product.price,
                    Product.currency,
                    Product.stock,
                    Product.sold_count,
                    Product.rating_avg,
                    Product.review_count,
                    Product.status,
                    Product.attributes,
                    Product.low_stock_threshold,
                    Product.created_at,
                    Category.name.label("category_name"),
                )
                .join(Category, Product.category_id == Category.id)
                .where(Product.id == product_id, Product.deleted_at == None)
            )
            row = (await self.db.execute(stmt)).mappings().one_or_none()
            return dict(row) if row else None
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id product_id={product_id}: {e}")
            raise RuntimeError("Database error while fetching product") from e

    async def get_images(self, product_id: uuid.UUID) -> list[dict]:
        try:
            stmt = (
                select(ProductImage)
                .where(ProductImage.product_id == product_id)
                .order_by(asc(ProductImage.sort_order))
            )
            rows = (await self.db.execute(stmt)).scalars().all()
            return [
                {"id": r.id, "url": r.url, "sort_order": r.sort_order, "option_value": r.option_value}
                for r in rows
            ]
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_images product_id={product_id}: {e}")
            raise RuntimeError("Database error while fetching images") from e

    async def get_image_by_id(self, image_id: uuid.UUID, product_id: uuid.UUID) -> ProductImage | None:
        try:
            stmt = select(ProductImage).where(
                ProductImage.id == image_id,
                ProductImage.product_id == product_id,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_image_by_id image_id={image_id}: {e}")
            raise RuntimeError("Database error while fetching image") from e

    async def delete_image(self, image: ProductImage) -> None:
        try:
            await self.db.delete(image)
            await self.db.commit()
            logger.info(f"Image supprimée id={image.id} product_id={image.product_id}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur delete_image image_id={image.id}: {e}")
            raise RuntimeError("Database error while deleting image") from e

    async def delete_image_and_promote(self, image: ProductImage) -> None:
        """Supprime une image et si c'était la principale (sort_order=1),
        promeut la suivante à sort_order=1 dans la même transaction."""
        try:
            was_main = image.sort_order == 1
            product_id = image.product_id

            # Récupérer la prochaine image avant suppression
            next_image = None
            if was_main:
                stmt = (
                    select(ProductImage)
                    .where(
                        ProductImage.product_id == product_id,
                        ProductImage.id != image.id,
                    )
                    .order_by(asc(ProductImage.sort_order))
                    .limit(1)
                )
                result = await self.db.execute(stmt)
                next_image = result.scalar_one_or_none()

            await self.db.delete(image)
            await self.db.flush()  # supprime d'abord pour libérer la contrainte unique

            if next_image is not None:
                next_image.sort_order = 1

            await self.db.commit()
            logger.info(f"Image supprimée id={image.id}, promue={next_image.id if next_image else None}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur delete_image_and_promote image_id={image.id}: {e}")
            raise RuntimeError("Database error while deleting image") from e

    async def get_existing_sort_orders(self, product_id: uuid.UUID) -> set[int]:
        try:
            stmt = select(ProductImage.sort_order).where(ProductImage.product_id == product_id)
            rows = (await self.db.execute(stmt)).scalars().all()
            return set(rows)
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_existing_sort_orders product_id={product_id}: {e}")
            raise RuntimeError("Database error while checking sort orders") from e

    async def bulk_insert_images(self, images: list[ProductImage]) -> list[ProductImage]:
        try:
            for img in images:
                self.db.add(img)
            await self.db.commit()
            for img in images:
                await self.db.refresh(img)
            logger.info(f"Bulk insert {len(images)} images product_id={images[0].product_id}")
            return images
        except IntegrityError as e:
            await self.db.rollback()
            logger.warning(f"Conflict bulk insert images: {e}")
            raise ValueError("Deux photos ont la même position : réorganisez-les puis réessayez.") from e
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur bulk_insert_images: {e}")
            raise RuntimeError("Database error while inserting images") from e

    async def get_owner_listing(
        self,
        *,
        tenant_id: int,
        status_filter: Optional[ProductStatus],
        category_id: Optional[uuid.UUID],
        page: int,
        limit: int,
    ) -> tuple[list[dict], int]:
        conditions = [Product.tenant_id == tenant_id]

        if status_filter is not None:
            conditions.append(Product.status == status_filter)
        # status_filter None → tous les statuts (ACTIVE, INACTIVE, DELETED), pas de filtre deleted_at

        if category_id is not None:
            conditions.append(Product.category_id.in_(_subtree_ids(Category.id == category_id)))

        pi = aliased(ProductImage)

        try:
            count_stmt = (
                select(func.count())
                .select_from(Product)
                .where(*conditions)
            )
            total: int = (await self.db.execute(count_stmt)).scalar_one()

            stmt = (
                select(
                    Product.id,
                    Product.category_id,
                    Product.title,
                    Product.description,
                    Product.price,
                    Product.currency,
                    Product.stock,
                    Product.status,
                    Product.created_at,
                    Category.name.label("category_name"),
                    pi.url.label("main_image"),
                )
                .join(Category, Product.category_id == Category.id)
                .outerjoin(pi, and_(pi.product_id == Product.id, pi.sort_order == 1))
                .where(*conditions)
                .order_by(desc(Product.created_at))
                .limit(limit)
                .offset((page - 1) * limit)
            )

            rows = (await self.db.execute(stmt)).mappings().all()
            return [dict(r) for r in rows], total

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_owner_listing tenant_id={tenant_id}: {e}")
            raise RuntimeError("Database error while fetching owner products") from e

    async def get_admin_listing(
        self,
        *,
        tenant_id: Optional[int],
        status_filter: Optional[ProductStatus],
        category_id: Optional[uuid.UUID],
        page: int,
        limit: int,
    ) -> tuple[list[dict], int]:
        conditions = []

        if tenant_id is not None:
            conditions.append(Product.tenant_id == tenant_id)
        if status_filter is not None:
            conditions.append(Product.status == status_filter)
        if category_id is not None:
            conditions.append(Product.category_id.in_(_subtree_ids(Category.id == category_id)))

        pi = aliased(ProductImage)

        try:
            count_stmt = select(func.count()).select_from(Product)
            if conditions:
                count_stmt = count_stmt.where(*conditions)
            total: int = (await self.db.execute(count_stmt)).scalar_one()

            pi = aliased(ProductImage)
            stmt = (
                select(
                    Product.id,
                    Product.tenant_id,
                    Product.category_id,
                    Product.title,
                    Product.price,
                    Product.currency,
                    Product.stock,
                    Product.status,
                    Product.created_at,
                    Category.name.label("category_name"),
                    pi.url.label("main_image"),
                )
                .join(Category, Product.category_id == Category.id)
                .outerjoin(pi, and_(pi.product_id == Product.id, pi.sort_order == 1))
                .order_by(desc(Product.created_at))
                .limit(limit)
                .offset((page - 1) * limit)
            )
            if conditions:
                stmt = stmt.where(*conditions)

            rows = (await self.db.execute(stmt)).mappings().all()
            return [dict(r) for r in rows], total

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_admin_listing: {e}")
            raise RuntimeError("Database error while fetching admin products") from e

    async def get_tenant_ids_by_category(self, category_name: str | None) -> list[int]:
        """Retourne les tenant_ids distincts ayant des produits actifs,
        optionnellement filtrés par nom de catégorie."""
        try:
            conditions = [
                Product.status == ProductStatus.active,
                Product.deleted_at == None,
            ]
            if category_name:
                conditions.append(Product.category_id.in_(_subtree_ids(Category.name == category_name)))

            stmt = (
                select(Product.tenant_id)
                .join(Category, Product.category_id == Category.id)
                .where(*conditions)
                .distinct()
            )
            rows = (await self.db.execute(stmt)).scalars().all()
            return list(rows)
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_tenant_ids_by_category: {e}")
            raise RuntimeError("Database error while fetching tenant ids") from e

    async def count_products_by_tenant_ids(
        self, tenant_ids: list[int]
    ) -> list[dict]:
        """Compte les produits actifs par boutique (tenant_id)."""
        if not tenant_ids:
            return []
        try:
            stmt = (
                select(Product.tenant_id, func.count(Product.id).label("product_count"))
                .where(
                    Product.tenant_id.in_(tenant_ids),
                    Product.status == ProductStatus.active,
                    Product.deleted_at == None,
                )
                .group_by(Product.tenant_id)
            )
            rows = (await self.db.execute(stmt)).mappings().all()
            return [
                {"tenant_id": r["tenant_id"], "product_count": r["product_count"]}
                for r in rows
            ]
        except SQLAlchemyError as e:
            logger.error(f"Erreur count_products_by_tenant_ids: {e}")
            raise RuntimeError("Database error while counting products") from e

    async def decrement_stock_batch(self, items: list[dict]) -> list[dict]:
        """Décrémente le stock de façon atomique.
        items: list of {product_id: UUID, qty: int, variant_id?: UUID}
        - variant_id présent → décrémente product_variants.stock
        - variant_id absent  → décrémente products.stock
        Lève ValueError si le stock est insuffisant pour l'un des items.
        Retourne les alertes stock bas / rupture à notifier au vendeur (best-effort,
        à envoyer après commit) : [{"type": "low_stock"|"out_of_stock", "product_id",
        "title", "tenant_id", "stock", "threshold"}].
        """
        alerts: list[dict] = []
        try:
            async with self.db.begin_nested():
                for item in items:
                    qty = item["qty"]
                    variant_id = item.get("variant_id")
                    if variant_id:
                        # Décrémente la variante
                        stmt = (
                            update(ProductVariant)
                            .where(ProductVariant.id == variant_id)
                            .where(ProductVariant.is_active.is_(True))
                            .where(ProductVariant.stock >= qty)
                            .values(stock=ProductVariant.stock - qty)
                            .execution_options(synchronize_session="fetch")
                        )
                        result = await self.db.execute(stmt)
                        if result.rowcount == 0:
                            raise ValueError(
                                f"Stock insuffisant pour la variante {variant_id}"
                            )
                        # Synchronise le stock agrégé du produit parent (+ compteur de ventes)
                        await self.db.execute(
                            update(Product)
                            .where(Product.id == item["product_id"])
                            .values(stock=Product.stock - qty, sold_count=Product.sold_count + qty)
                            .execution_options(synchronize_session="fetch")
                        )
                    else:
                        stmt = (
                            update(Product)
                            .where(Product.id == item["product_id"])
                            .where(Product.stock >= qty)
                            .values(stock=Product.stock - qty, sold_count=Product.sold_count + qty)
                            .execution_options(synchronize_session="fetch")
                        )
                        result = await self.db.execute(stmt)
                        if result.rowcount == 0:
                            raise ValueError(
                                f"Stock insuffisant pour le produit {item['product_id']}"
                            )

                # Un même produit ne déclenche qu'une alerte par appel, même décrémenté
                # plusieurs fois dans le lot (plusieurs variantes d'un même produit).
                for product_id in {item["product_id"] for item in items}:
                    product = (await self.db.execute(
                        select(Product).where(Product.id == product_id)
                    )).scalar_one_or_none()
                    if product is None:
                        continue
                    alert_type = self._apply_stock_alert_flags(product)
                    if alert_type:
                        alerts.append({
                            "type": alert_type,
                            "product_id": str(product.id),
                            "title": product.title,
                            "tenant_id": product.tenant_id,
                            "stock": product.stock,
                            "threshold": product.low_stock_threshold,
                        })
            await self.db.commit()
        except ValueError:
            await self.db.rollback()
            raise
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur decrement_stock_batch: {e}")
            raise RuntimeError("Database error during stock decrement") from e
        return alerts

    @staticmethod
    def _apply_stock_alert_flags(product: Product) -> str | None:
        """Met à jour les flags anti-spam selon le stock courant ; renvoie le type
        d'alerte à envoyer s'il y en a une ("low_stock" / "out_of_stock" / None).
        Ne fait rien si le vendeur n'a pas configuré de seuil (low_stock_threshold NULL)."""
        if product.low_stock_threshold is None:
            return None
        if product.stock <= 0:
            if product.out_of_stock_alert_sent:
                return None
            product.out_of_stock_alert_sent = True
            return "out_of_stock"
        product.out_of_stock_alert_sent = False
        if product.stock <= product.low_stock_threshold:
            if product.low_stock_alert_sent:
                return None
            product.low_stock_alert_sent = True
            return "low_stock"
        product.low_stock_alert_sent = False
        return None

    async def restore_stock_batch(self, items: list[dict]) -> None:
        """Réincrémente le stock après annulation de commande.
        items: list of {product_id: UUID, qty: int, variant_id?: UUID}
        Le compteur de ventes est décrémenté même si la variante a été retirée.
        """
        try:
            async with self.db.begin_nested():
                for item in items:
                    qty = item["qty"]
                    variant_id = item.get("variant_id")
                    await self.db.execute(
                        update(Product)
                        .where(Product.id == item["product_id"])
                        .values(sold_count=func.greatest(Product.sold_count - qty, 0))
                        .execution_options(synchronize_session="fetch")
                    )
                    if variant_id:
                        # Restaure la variante (si elle est toujours proposée)
                        restored = await self.db.execute(
                            update(ProductVariant)
                            .where(ProductVariant.id == variant_id)
                            .where(ProductVariant.is_active.is_(True))
                            .values(stock=ProductVariant.stock + qty)
                            .execution_options(synchronize_session="fetch")
                        )
                        if restored.rowcount == 0:
                            logger.info(f"restore_stock variante retirée {variant_id} — stock non restauré")
                            continue
                        # Synchronise le stock agrégé du produit parent
                        await self.db.execute(
                            update(Product)
                            .where(Product.id == item["product_id"])
                            .values(stock=Product.stock + qty)
                            .execution_options(synchronize_session="fetch")
                        )
                    else:
                        await self.db.execute(
                            update(Product)
                            .where(Product.id == item["product_id"])
                            .values(stock=Product.stock + qty)
                            .execution_options(synchronize_session="fetch")
                        )

                # Stock remonté : réarme les alertes pour un prochain passage sous le seuil.
                for product_id in {item["product_id"] for item in items}:
                    product = (await self.db.execute(
                        select(Product).where(Product.id == product_id)
                    )).scalar_one_or_none()
                    if product is not None:
                        self._apply_stock_alert_flags(product)
            await self.db.commit()
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur restore_stock_batch: {e}")
            raise RuntimeError("Database error during stock restore") from e

    async def get_category_attributes(self, category_id: uuid.UUID) -> list[CategoryAttribute]:
        """Retourne les attributs de la catégorie, avec héritage depuis le parent si vide."""
        try:
            def _attrs_stmt(cid):
                return (
                    select(CategoryAttribute)
                    .where(CategoryAttribute.category_id == cid)
                    .order_by(asc(CategoryAttribute.position), asc(CategoryAttribute.name))
                )

            attrs = list((await self.db.execute(_attrs_stmt(category_id))).scalars().all())
            if not attrs:
                # Héritage : remonter au parent si la sous-catégorie n'a pas ses propres attributs
                cat_result = await self.db.execute(
                    select(Category.parent_id).where(Category.id == category_id)
                )
                parent_id = cat_result.scalar_one_or_none()
                if parent_id:
                    attrs = list((await self.db.execute(_attrs_stmt(parent_id))).scalars().all())
            return attrs
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_category_attributes category_id={category_id}: {e}")
            raise RuntimeError("Database error while fetching category attributes") from e

    async def get_size_guide(self, category_id: uuid.UUID) -> dict | None:
        """Guide des tailles de la catégorie, sinon celui du parent le plus proche."""
        from app.db.models.category import Category

        current = category_id
        for _ in range(5):  # profondeur de l'arbre des catégories, bornée
            row = (await self.db.execute(
                select(Category.size_guide, Category.parent_id).where(Category.id == current)
            )).first()
            if row is None:
                return None
            if row.size_guide:
                return row.size_guide
            if not row.parent_id:
                return None
            current = row.parent_id
        return None

    async def get_variants(self, product_id: uuid.UUID) -> list[ProductVariant]:
        try:
            stmt = (
                select(ProductVariant)
                .where(ProductVariant.product_id == product_id, ProductVariant.is_active.is_(True))
                .order_by(asc(ProductVariant.id))
            )
            return list((await self.db.execute(stmt)).scalars().all())
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_variants product_id={product_id}: {e}")
            raise RuntimeError("Database error while fetching variants") from e

    async def sync_variants(
        self, product_id: uuid.UUID, variants_data: list[dict]
    ) -> list[ProductVariant]:
        """Met à jour les variantes SUR PLACE (jamais supprimées : paniers et
        commandes référencent leur id).

        - variante reconnue par son id, sinon par sa combinaison d'attributs →
          mise à jour (stock, prix, SKU, réactivée si besoin) ;
        - nouvelle combinaison → créée ;
        - variante absente du payload → désactivée, stock à 0.
        """
        def key(attrs: dict) -> tuple:
            return tuple(sorted((str(k), str(v)) for k, v in (attrs or {}).items()))

        try:
            existing = list((await self.db.execute(
                select(ProductVariant).where(ProductVariant.product_id == product_id)
            )).scalars().all())
            by_id = {str(v.id): v for v in existing}
            by_key = {key(v.attrs): v for v in existing}
            kept: set[str] = set()
            result: list[ProductVariant] = []
            for vd in variants_data:
                variant = by_id.get(str(vd.get("id") or "")) or by_key.get(key(vd["attrs"]))
                if variant is None or str(variant.id) in kept:
                    variant = ProductVariant(product_id=product_id)
                    self.db.add(variant)
                variant.attrs = vd["attrs"]
                variant.stock = vd["stock"]
                variant.price = vd.get("price")
                variant.sku = vd.get("sku")
                variant.is_active = True
                await self.db.flush()
                kept.add(str(variant.id))
                result.append(variant)
            for variant in existing:
                if str(variant.id) not in kept and variant.is_active:
                    variant.is_active = False
                    variant.stock = 0
            await self.db.commit()
            for v in result:
                await self.db.refresh(v)
            logger.info(f"sync_variants product_id={product_id} actives={len(result)} existantes={len(existing)}")
            return result
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur sync_variants product_id={product_id}: {e}")
            raise RuntimeError("Database error while syncing variants") from e

    async def get_sitemap_rows(self, *, offset: int, limit: int) -> list[dict]:
        """Produits actifs pour le sitemap : id, boutique, titre, date de mise à jour."""
        try:
            stmt = (
                select(Product.id, Product.tenant_id, Product.title, Product.updated_at)
                .where(Product.status == ProductStatus.active, Product.deleted_at == None)
                .order_by(Product.created_at, Product.id)
                .offset(offset)
                .limit(limit)
            )
            return [dict(r._mapping) for r in (await self.db.execute(stmt)).all()]
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_sitemap_rows: {e}")
            raise RuntimeError("Database error while building sitemap") from e

    async def count_active(self) -> int:
        try:
            stmt = select(func.count()).select_from(Product).where(
                Product.status == ProductStatus.active, Product.deleted_at == None
            )
            return (await self.db.execute(stmt)).scalar_one()
        except SQLAlchemyError as e:
            logger.error(f"Erreur count_active: {e}")
            raise RuntimeError("Database error while counting products") from e

    async def get_listing(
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
    ) -> tuple[list[dict], int]:
        pi = aliased(ProductImage)

        conditions = [
            Product.status == ProductStatus.active,
            Product.deleted_at == None,
        ]

        if tenant_id is not None:
            conditions.append(Product.tenant_id == tenant_id)
        if category_id is not None:
            conditions.append(Product.category_id.in_(_subtree_ids(Category.id == category_id)))
        # Recherche : 1) tous les mots présents (accents et majuscules ignorés) dans le
        # titre, la description ou la catégorie ; 2) sinon, articles proches (fautes de frappe).
        words = _search_words(q) if q else []
        relevance = None
        approximate = False
        if q and not words:
            return [], 0, False
        if words:
            category_name = (
                select(Category.name).where(Category.id == Product.category_id).correlate(Product).scalar_subquery()
            )
            haystack = func.f_unaccent(func.lower(
                func.concat_ws(" ", Product.title, Product.description, category_name)
            ))
            title_cat = func.f_unaccent(func.lower(func.concat_ws(" ", Product.title, category_name)))
            needle = func.f_unaccent(" ".join(words))
            relevance = func.word_similarity(needle, title_cat)
            search_cond = and_(*[haystack.like(func.concat("%", func.f_unaccent(w), "%")) for w in words])
        if min_price is not None:
            conditions.append(Product.price >= min_price)
        if max_price is not None:
            conditions.append(Product.price <= max_price)
        if currency is not None:
            conditions.append(Product.currency == currency)

        try:
            async def _count(conds) -> int:
                return (await self.db.execute(
                    select(func.count()).select_from(Product).where(*conds)
                )).scalar_one()

            if words:
                total: int = await _count([*conditions, search_cond])
                if total == 0:
                    search_cond = relevance >= FUZZY_THRESHOLD
                    total = await _count([*conditions, search_cond])
                    approximate = total > 0
                conditions.append(search_cond)
            else:
                total = await _count(conditions)

            if relevance is not None and (sort == "relevance" or approximate):
                order_col = desc(relevance)
            else:
                order_col = _SORT_MAP.get(sort, desc(Product.created_at))

            min_variant_price_sq = (
                select(func.min(ProductVariant.price))
                .where(
                    ProductVariant.product_id == Product.id,
                    ProductVariant.price.isnot(None),
                )
                .correlate(Product)
                .scalar_subquery()
            )

            stmt = (
                select(
                    Product.id,
                    Product.tenant_id,
                    Product.category_id,
                    Product.title,
                    Product.price,
                    Product.currency,
                    Product.stock,
                    Product.sold_count,
                    Product.rating_avg,
                    Product.review_count,
                    Product.attributes,
                    Product.created_at,
                    Category.name.label("category_name"),
                    pi.url.label("main_image"),
                    min_variant_price_sq.label("min_variant_price"),
                )
                .join(Category, Product.category_id == Category.id)
                .outerjoin(
                    pi,
                    and_(pi.product_id == Product.id, pi.sort_order == 1),
                )
                .where(*conditions)
                .order_by(order_col, desc(Product.created_at), Product.id)
                .limit(limit)
                .offset((page - 1) * limit)
            )

            rows = (await self.db.execute(stmt)).mappings().all()
            return [dict(r) for r in rows], total, approximate

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_listing: {e}")
            raise RuntimeError("Database error while fetching products") from e

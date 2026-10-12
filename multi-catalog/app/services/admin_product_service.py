import uuid
from typing import Optional

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.moderation_log import ModerationLog
from app.db.models.product_image import ProductImage
from app.services.variant_rules import MAX_PRODUCT_IMAGES
from app.db.schemas.moderation import ProductAdminStatusResponse, ProductStatusUpdate
from app.db.schemas.product import (
    CategoryRef,
    ProductAdminDetail,
    ProductAdminItem,
    ProductAdminListResponse,
    ProductAdminUpdate,
    ProductImageRead,
)
from app.enums.moderation import ModerationAction, ModerationTargetType
from app.enums.product_status import ProductStatus
from app.repositories.admin_product_repository import AdminProductRepository
from app.repositories.product_repository import ProductRepository
from app.core.storage.local import delete_file, save_upload
from app.core.logging import get_logger

logger = get_logger("admin_product_service")

_STATUS_TO_ACTION: dict[ProductStatus, ModerationAction] = {
    ProductStatus.inactive: ModerationAction.deactivate,
    ProductStatus.active:   ModerationAction.restore,
    ProductStatus.deleted:  ModerationAction.delete,
}


class AdminProductService:
    def __init__(self, db: AsyncSession):
        self.repo = ProductRepository(db)
        self.admin_repo = AdminProductRepository(db)

    async def get_all_products(
        self,
        *,
        tenant_id: Optional[int],
        status_filter: Optional[ProductStatus],
        category_id: Optional[uuid.UUID],
        page: int,
        limit: int,
    ) -> ProductAdminListResponse:
        rows, total = await self.repo.get_admin_listing(
            tenant_id=tenant_id,
            status_filter=status_filter,
            category_id=category_id,
            page=page,
            limit=limit,
        )

        data = [
            ProductAdminItem(
                id=row["id"],
                tenant_id=row["tenant_id"],
                category=CategoryRef(id=row["category_id"], name=row["category_name"]),
                title=row["title"],
                price=row["price"],
                currency=row["currency"],
                stock=row["stock"],
                status=row["status"],
                main_image=row.get("main_image"),
                created_at=row["created_at"],
            )
            for row in rows
        ]

        return ProductAdminListResponse(data=data, total=total, page=page, limit=limit)

    async def update_product_status(
        self,
        product_id: uuid.UUID,
        data: ProductStatusUpdate,
        admin_id: uuid.UUID,
    ) -> ProductAdminStatusResponse:
        product = await self.admin_repo.get_by_id(product_id)
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        action = _STATUS_TO_ACTION.get(data.status)
        if action is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Statut de modération non pris en charge : {data.status}.",
            )

        log = ModerationLog(
            admin_id=admin_id,
            target_type=ModerationTargetType.product,
            target_id=product_id,
            action=action,
            reason=data.reason,
        )

        try:
            updated = await self.admin_repo.update_status_and_log(product, data.status, log)
        except RuntimeError as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

        return ProductAdminStatusResponse.model_validate(updated)

    async def get_product_detail(self, product_id: uuid.UUID) -> ProductAdminDetail:
        product = await self.admin_repo.get_by_id(product_id)
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        images = await self.repo.get_images(product_id)
        return ProductAdminDetail(
            id=product.id,
            tenant_id=product.tenant_id,
            category_id=product.category_id,
            title=product.title,
            description=product.description,
            price=product.price,
            currency=product.currency,
            stock=product.stock,
            status=product.status,
            images=[ProductImageRead(**img) for img in images],
            attributes=product.attributes or [],
            created_at=product.created_at,
        )

    async def update_product(
        self, product_id: uuid.UUID, data: ProductAdminUpdate
    ) -> ProductAdminDetail:
        product = await self.admin_repo.get_by_id(product_id)
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        if data.title is not None:
            product.title = data.title.strip()
        if data.description is not None:
            product.description = data.description
        if data.price is not None:
            product.price = data.price
        if data.stock is not None:
            product.stock = data.stock
        if data.status is not None:
            product.status = data.status
        if data.category_id is not None:
            category = await self.repo.get_active_category(data.category_id)
            if not category:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cette catégorie n'existe pas ou n'est plus active.",
                )
            product.category_id = data.category_id

        try:
            updated = await self.repo.update(product)
        except RuntimeError as e:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

        images = await self.repo.get_images(product_id)
        return ProductAdminDetail(
            id=updated.id,
            tenant_id=updated.tenant_id,
            category_id=updated.category_id,
            title=updated.title,
            description=updated.description,
            price=updated.price,
            currency=updated.currency,
            stock=updated.stock,
            status=updated.status,
            images=[ProductImageRead(**img) for img in images],
            attributes=updated.attributes or [],
            created_at=updated.created_at,
        )

    async def upload_images(
        self, product_id: uuid.UUID, files: list[UploadFile]
    ) -> list[ProductImageRead]:
        product = await self.admin_repo.get_by_id(product_id)
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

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
            images.append(ProductImage(product_id=product_id, url=url, sort_order=next_order + i))

        try:
            created = await self.repo.bulk_insert_images(images)
        except (ValueError, RuntimeError) as e:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

        return [ProductImageRead.model_validate(img) for img in created]

    async def delete_image(self, product_id: uuid.UUID, image_id: uuid.UUID) -> None:
        product = await self.admin_repo.get_by_id(product_id)
        if not product:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Produit introuvable : il a peut-être été retiré de la vente.")

        image = await self.repo.get_image_by_id(image_id, product_id)
        if not image:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo introuvable.")

        try:
            await self.repo.delete_image_and_promote(image)
            delete_file(image.url)
        except RuntimeError as e:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

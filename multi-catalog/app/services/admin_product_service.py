import uuid
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.moderation_log import ModerationLog
from app.db.schemas.moderation import ProductAdminStatusResponse, ProductStatusUpdate
from app.db.schemas.product import (
    CategoryRef,
    ProductAdminItem,
    ProductAdminListResponse,
)
from app.enums.moderation import ModerationAction, ModerationTargetType
from app.enums.product_status import ProductStatus
from app.repositories.admin_product_repository import AdminProductRepository
from app.repositories.product_repository import ProductRepository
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
                main_image=row.get("main_image"),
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
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found")

        action = _STATUS_TO_ACTION.get(data.status)
        if action is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported status for moderation: {data.status}",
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

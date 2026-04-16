import uuid
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.product import (
    CategoryRef,
    ProductAdminItem,
    ProductAdminListResponse,
)
from app.enums.product_status import ProductStatus
from app.repositories.product_repository import ProductRepository
from app.core.logging import get_logger

logger = get_logger("admin_product_service")


class AdminProductService:
    def __init__(self, db: AsyncSession):
        self.repo = ProductRepository(db)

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
                created_at=row["created_at"],
            )
            for row in rows
        ]

        return ProductAdminListResponse(data=data, total=total, page=page, limit=limit)

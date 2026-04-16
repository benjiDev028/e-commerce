import uuid

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.moderation_log import ModerationLog
from app.db.models.product import Product
from app.enums.product_status import ProductStatus
from app.core.logging import get_logger

logger = get_logger("admin_product_repository")


class AdminProductRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, product_id: uuid.UUID) -> Product | None:
        try:
            stmt = select(Product).where(Product.id == product_id)
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id product_id={product_id}: {e}")
            raise RuntimeError("Database error while fetching product") from e

    async def update_status_and_log(
        self,
        product: Product,
        new_status: ProductStatus,
        log: ModerationLog,
    ) -> Product:
        try:
            product.status = new_status
            self.db.add(log)
            await self.db.commit()
            await self.db.refresh(product)
            logger.info(
                f"AUDIT admin_status_update product_id={product.id} "
                f"status={new_status} admin_id={log.admin_id}"
            )
            return product
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update_status_and_log product_id={product.id}: {e}")
            raise RuntimeError("Database error while updating product status") from e

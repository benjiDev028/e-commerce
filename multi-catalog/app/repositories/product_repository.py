import uuid

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
from app.db.models.product import Product
from app.core.logging import get_logger

logger = get_logger("product_repository")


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
            raise ValueError("Product creation conflict") from e
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create product: {e}")
            raise RuntimeError("Database error while creating product") from e

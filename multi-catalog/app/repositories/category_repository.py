import uuid

from sqlalchemy import select, asc
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
from app.db.models.category_attribute import CategoryAttribute
from app.core.logging import get_logger

logger = get_logger("category_repository")


class CategoryRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_all_active(self) -> list[Category]:
        try:
            stmt = (
                select(Category)
                .where(Category.is_active == True, Category.deleted_at == None)
                .order_by(Category.name)
            )
            result = await self.db.execute(stmt)
            return list(result.scalars().all())
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all_active: {e}")
            raise RuntimeError("Database error while fetching categories") from e

    async def get_by_id(self, category_id: uuid.UUID) -> Category | None:
        try:
            stmt = select(Category).where(
                Category.id == category_id,
                Category.deleted_at == None,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id category_id={category_id}: {e}")
            raise RuntimeError("Database error while fetching category") from e

    async def get_attributes(self, category_id: uuid.UUID) -> list[CategoryAttribute]:
        try:
            stmt = (
                select(CategoryAttribute)
                .where(CategoryAttribute.category_id == category_id)
                .order_by(asc(CategoryAttribute.position), asc(CategoryAttribute.name))
            )
            return list((await self.db.execute(stmt)).scalars().all())
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_attributes category_id={category_id}: {e}")
            raise RuntimeError("Database error while fetching category attributes") from e

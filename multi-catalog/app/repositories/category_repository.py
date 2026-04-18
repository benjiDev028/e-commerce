from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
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

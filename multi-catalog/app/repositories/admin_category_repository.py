import uuid
from sqlalchemy import select, func
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
from app.core.logging import get_logger

logger = get_logger("admin_category_repository")


class AdminCategoryRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, category_id: uuid.UUID) -> Category | None:
        try:
            stmt = select(Category).where(Category.id == category_id)
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id category_id={category_id}: {e}")
            raise RuntimeError("Database error while fetching category") from e

    async def get_by_name_ilike(self, name: str) -> Category | None:
        try:
            stmt = select(Category).where(func.lower(Category.name) == name.lower())
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_name_ilike name={name}: {e}")
            raise RuntimeError("Database error while checking category name") from e

    async def update(self, category: Category) -> Category:
        try:
            await self.db.commit()
            await self.db.refresh(category)
            logger.info(f"Category mise à jour id={category.id} name={category.name} is_active={category.is_active}")
            return category
        except IntegrityError as e:
            await self.db.rollback()
            logger.warning(f"Conflict update category id={category.id}: {e}")
            raise ValueError("Category name already exists") from e
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update category id={category.id}: {e}")
            raise RuntimeError("Database error while updating category") from e

    async def create(self, category: Category) -> Category:
        try:
            self.db.add(category)
            await self.db.commit()
            await self.db.refresh(category)
            logger.info(f"Category créée id={category.id} name={category.name}")
            return category
        except IntegrityError as e:
            await self.db.rollback()
            logger.warning(f"Conflict création category name={category.name}: {e}")
            raise ValueError("Category name already exists") from e
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create category: {e}")
            raise RuntimeError("Database error while creating category") from e

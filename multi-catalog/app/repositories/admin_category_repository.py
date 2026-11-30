import uuid
from datetime import datetime, timezone

from sqlalchemy import select, func, asc
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
from app.db.models.category_attribute import CategoryAttribute
from app.db.models.product import Product
from app.enums.product_status import ProductStatus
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
            raise ValueError("Une catégorie porte déjà ce nom.") from e
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update category id={category.id}: {e}")
            raise RuntimeError("Database error while updating category") from e

    async def count_active_products(self, category_id: uuid.UUID) -> int:
        try:
            stmt = (
                select(func.count())
                .select_from(Product)
                .where(
                    Product.category_id == category_id,
                    Product.status == ProductStatus.active,
                    Product.deleted_at == None,
                )
            )
            return (await self.db.execute(stmt)).scalar_one()
        except SQLAlchemyError as e:
            logger.error(f"Erreur count_active_products category_id={category_id}: {e}")
            raise RuntimeError("Database error while counting active products") from e

    async def soft_delete(self, category: Category) -> None:
        try:
            category.is_active = False
            category.deleted_at = datetime.now(timezone.utc)
            await self.db.commit()
            logger.info(f"AUDIT category_soft_deleted id={category.id} name={category.name}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur soft_delete category id={category.id}: {e}")
            raise RuntimeError("Database error while deleting category") from e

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
            raise ValueError("Une catégorie porte déjà ce nom.") from e
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create category: {e}")
            raise RuntimeError("Database error while creating category") from e

    # ── Attributs de catégorie ────────────────────────────────────────────────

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
            raise RuntimeError("Database error while fetching attributes") from e

    async def get_attribute_by_id(self, attr_id: uuid.UUID) -> CategoryAttribute | None:
        try:
            stmt = select(CategoryAttribute).where(CategoryAttribute.id == attr_id)
            return (await self.db.execute(stmt)).scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_attribute_by_id attr_id={attr_id}: {e}")
            raise RuntimeError("Database error while fetching attribute") from e

    async def create_attribute(self, attr: CategoryAttribute) -> CategoryAttribute:
        try:
            self.db.add(attr)
            await self.db.commit()
            await self.db.refresh(attr)
            logger.info(f"CategoryAttribute créé id={attr.id} name={attr.name}")
            return attr
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create_attribute: {e}")
            raise RuntimeError("Database error while creating attribute") from e

    async def update_attribute(self, attr: CategoryAttribute) -> CategoryAttribute:
        try:
            await self.db.commit()
            await self.db.refresh(attr)
            logger.info(f"CategoryAttribute mis à jour id={attr.id}")
            return attr
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update_attribute id={attr.id}: {e}")
            raise RuntimeError("Database error while updating attribute") from e

    async def delete_attribute(self, attr: CategoryAttribute) -> None:
        try:
            await self.db.delete(attr)
            await self.db.commit()
            logger.info(f"CategoryAttribute supprimé id={attr.id}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur delete_attribute id={attr.id}: {e}")
            raise RuntimeError("Database error while deleting attribute") from e

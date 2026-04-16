import uuid

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
from app.db.schemas.category import CategoryCreate, CategoryRead, CategoryUpdate
from app.repositories.admin_category_repository import AdminCategoryRepository
from app.core.logging import get_logger

logger = get_logger("admin_category_service")


class AdminCategoryService:
    def __init__(self, db: AsyncSession):
        self.repo = AdminCategoryRepository(db)

    async def create_category(self, data: CategoryCreate) -> CategoryRead:
        name = data.name.strip()
        logger.info(f"create_category name={name} parent_id={data.parent_id}")

        if data.parent_id is not None:
            parent = await self.repo.get_by_id(data.parent_id)
            if not parent:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Parent category not found"
                )

        existing = await self.repo.get_by_name_ilike(name)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Category name already exists"
            )

        category = Category(
            name=name,
            parent_id=data.parent_id,
            is_active=data.is_active,
        )

        try:
            created = await self.repo.create(category)
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(e)
            )

        return CategoryRead.model_validate(created)

    async def update_category(self, category_id: uuid.UUID, data: CategoryUpdate) -> CategoryRead:
        category = await self.repo.get_by_id(category_id)
        if not category:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Category not found"
            )

        if data.name is not None:
            name = data.name.strip()
            existing = await self.repo.get_by_name_ilike(name)
            if existing and existing.id != category_id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Category name already exists"
                )
            category.name = name

        if data.is_active is not None:
            if not data.is_active and category.is_active:
                logger.warning(
                    f"AUDIT category_deactivated id={category_id} name={category.name} "
                    f"— products in this category will be hidden from public listing"
                )
            category.is_active = data.is_active

        try:
            updated = await self.repo.update(category)
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(e)
            )

        return CategoryRead.model_validate(updated)

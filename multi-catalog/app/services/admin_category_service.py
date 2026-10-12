import uuid

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
from app.db.models.category_attribute import CategoryAttribute
from app.db.schemas.category import (
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    CategoryAttributeCreate,
    CategoryAttributeRead,
    CategoryAttributeUpdate,
)
from app.repositories.admin_category_repository import AdminCategoryRepository
from app.core.cache import get_redis
from app.core.logging import get_logger

logger = get_logger("admin_category_service")

_CACHE_KEYS = ("categories:flat", "categories:tree")


async def _invalidate_category_cache() -> None:
    """Supprime les clés Redis du cache catégories après toute modification."""
    redis = await get_redis()
    if redis:
        await redis.delete(*_CACHE_KEYS)
        logger.info("category_cache invalidated")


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
                    detail="Catégorie parente introuvable."
                )

        existing = await self.repo.get_by_name_ilike(name)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Une catégorie porte déjà ce nom."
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

        await _invalidate_category_cache()
        return CategoryRead.model_validate(created)

    async def delete_category(self, category_id: uuid.UUID) -> None:
        category = await self.repo.get_by_id(category_id)
        if not category:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Catégorie introuvable."
            )

        active_count = await self.repo.count_active_products(category_id)
        if active_count > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Suppression impossible : {active_count} produit(s) actif(s) utilisent cette catégorie. Changez-les de catégorie d'abord.",
            )

        try:
            await self.repo.soft_delete(category)
        except RuntimeError as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

        await _invalidate_category_cache()

    async def update_category(self, category_id: uuid.UUID, data: CategoryUpdate) -> CategoryRead:
        category = await self.repo.get_by_id(category_id)
        if not category:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Catégorie introuvable."
            )

        if data.name is not None:
            name = data.name.strip()
            existing = await self.repo.get_by_name_ilike(name)
            if existing and existing.id != category_id:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Une catégorie porte déjà ce nom."
                )
            category.name = name

        if data.is_active is not None:
            if not data.is_active and category.is_active:
                logger.warning(
                    f"AUDIT category_deactivated id={category_id} name={category.name} "
                    f"— products in this category will be hidden from public listing"
                )
            category.is_active = data.is_active

        # Guide des tailles : remplacé s'il est fourni, supprimé si null explicite
        if "size_guide" in data.model_fields_set:
            category.size_guide = data.size_guide.model_dump() if data.size_guide else None
            logger.info(f"AUDIT category_size_guide id={category_id} {'mis à jour' if data.size_guide else 'supprimé'}")

        try:
            updated = await self.repo.update(category)
        except ValueError as e:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(e)
            )

        await _invalidate_category_cache()
        return CategoryRead.model_validate(updated)

    # ── Attributs ─────────────────────────────────────────────────────────────

    async def get_attributes(self, category_id: uuid.UUID) -> list[CategoryAttributeRead]:
        category = await self.repo.get_by_id(category_id)
        if not category:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catégorie introuvable.")
        attrs = await self.repo.get_attributes(category_id)
        return [CategoryAttributeRead.model_validate(a) for a in attrs]

    async def create_attribute(
        self, category_id: uuid.UUID, data: CategoryAttributeCreate
    ) -> CategoryAttributeRead:
        category = await self.repo.get_by_id(category_id)
        if not category:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catégorie introuvable.")

        attr = CategoryAttribute(
            category_id=category_id,
            name=data.name.strip(),
            type=data.type,
            values=data.values,
            position=data.position,
        )
        try:
            created = await self.repo.create_attribute(attr)
        except RuntimeError as e:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

        return CategoryAttributeRead.model_validate(created)

    async def update_attribute(
        self, attr_id: uuid.UUID, data: CategoryAttributeUpdate
    ) -> CategoryAttributeRead:
        attr = await self.repo.get_attribute_by_id(attr_id)
        if not attr:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attribut introuvable.")

        if data.name is not None:
            attr.name = data.name.strip()
        if data.type is not None:
            attr.type = data.type
        if data.values is not None:
            attr.values = data.values
        if data.position is not None:
            attr.position = data.position

        try:
            updated = await self.repo.update_attribute(attr)
        except RuntimeError as e:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

        return CategoryAttributeRead.model_validate(updated)

    async def delete_attribute(self, attr_id: uuid.UUID) -> None:
        attr = await self.repo.get_attribute_by_id(attr_id)
        if not attr:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attribut introuvable.")
        try:
            await self.repo.delete_attribute(attr)
        except RuntimeError as e:
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(e))

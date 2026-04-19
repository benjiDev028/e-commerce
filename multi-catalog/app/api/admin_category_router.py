import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.category import (
    CategoryCreate,
    CategoryRead,
    CategoryUpdate,
    CategoryAttributeCreate,
    CategoryAttributeRead,
    CategoryAttributeUpdate,
)
from app.services.admin_category_service import AdminCategoryService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole

router = APIRouter(prefix="/admin/categories", tags=["admin - categories"])


@router.post("/create", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
async def create_category(
    data: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    return await service.create_category(data)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    category_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    await service.delete_category(category_id)


@router.patch("/{category_id}", response_model=CategoryRead)
async def update_category(
    category_id: uuid.UUID,
    data: CategoryUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    return await service.update_category(category_id, data)


# ── Attributs de catégorie ────────────────────────────────────────────────────

@router.get(
    "/{category_id}/attributes",
    response_model=list[CategoryAttributeRead],
    tags=["admin - category attributes"],
)
async def list_attributes(
    category_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    return await service.get_attributes(category_id)


@router.post(
    "/{category_id}/attributes",
    response_model=CategoryAttributeRead,
    status_code=status.HTTP_201_CREATED,
    tags=["admin - category attributes"],
)
async def create_attribute(
    category_id: uuid.UUID,
    data: CategoryAttributeCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    return await service.create_attribute(category_id, data)


@router.patch(
    "/attributes/{attr_id}",
    response_model=CategoryAttributeRead,
    tags=["admin - category attributes"],
)
async def update_attribute(
    attr_id: uuid.UUID,
    data: CategoryAttributeUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    return await service.update_attribute(attr_id, data)


@router.delete(
    "/attributes/{attr_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["admin - category attributes"],
)
async def delete_attribute(
    attr_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    await service.delete_attribute(attr_id)

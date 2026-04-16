from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.category import CategoryCreate, CategoryRead, CategoryUpdate
import uuid
from app.services.admin_category_service import AdminCategoryService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole

router = APIRouter(prefix="/admin/categories", tags=["admin - categories"])


@router.post("create", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
async def create_category(
    data: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    return await service.create_category(data)


@router.patch("/{category_id}", response_model=CategoryRead)
async def update_category(
    category_id: uuid.UUID,
    data: CategoryUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminCategoryService(db)
    return await service.update_category(category_id, data)

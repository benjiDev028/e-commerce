import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.moderation import ProductAdminStatusResponse, ProductStatusUpdate
from app.db.schemas.product import (
    ProductAdminDetail,
    ProductAdminListResponse,
    ProductAdminUpdate,
    ProductImageRead,
)
from app.enums.product_status import ProductStatus
from app.services.admin_product_service import AdminProductService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole

router = APIRouter(prefix="/admin/products", tags=["admin - products"])


@router.get("", response_model=ProductAdminListResponse)
async def list_all_products(
    tenant_id: Optional[int] = Query(None),
    category_id: Optional[uuid.UUID] = Query(None),
    status_filter: Optional[ProductStatus] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminProductService(db)
    return await service.get_all_products(
        tenant_id=tenant_id,
        status_filter=status_filter,
        category_id=category_id,
        page=page,
        limit=limit,
    )


@router.get("/{product_id}", response_model=ProductAdminDetail)
async def get_product_detail(
    product_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminProductService(db)
    return await service.get_product_detail(product_id)


@router.patch("/{product_id}", response_model=ProductAdminDetail)
async def update_product(
    product_id: uuid.UUID,
    data: ProductAdminUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminProductService(db)
    return await service.update_product(product_id, data)


@router.patch("/{product_id}/status", response_model=ProductAdminStatusResponse)
async def update_product_status(
    product_id: uuid.UUID,
    data: ProductStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminProductService(db)
    return await service.update_product_status(
        product_id=product_id,
        data=data,
        admin_id=current_user["user_id"],
    )


@router.post(
    "/{product_id}/images/upload",
    response_model=list[ProductImageRead],
    status_code=status.HTTP_201_CREATED,
)
async def upload_product_images(
    product_id: uuid.UUID,
    files: list[UploadFile] = File(...),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminProductService(db)
    return await service.upload_images(product_id, files)


@router.delete(
    "/{product_id}/images/{image_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_product_image(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminProductService(db)
    await service.delete_image(product_id, image_id)

import uuid
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.product import (
    PresignRequest,
    PresignResponse,
    ProductCreate,
    ProductDeleteResponse,
    ProductDetail,
    ProductImageRead,
    ProductImagesCreate,
    ProductListResponse,
    ProductOwnerListResponse,
    ProductRead,
    ProductUpdate,
)
from app.enums.currency import Currency
from app.enums.product_status import ProductStatus
from app.services.product_service import ProductService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=ProductListResponse)
async def list_products(
    category_id: Optional[uuid.UUID] = Query(None),
    q: Optional[str] = Query(None, min_length=1, max_length=100),
    min_price: Optional[Decimal] = Query(None, gt=0),
    max_price: Optional[Decimal] = Query(None, gt=0),
    currency: Optional[Currency] = Query(None),
    sort: str = Query("newest", pattern="^(price_asc|price_desc|newest)$"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    service = ProductService(db)
    return await service.get_products(
        category_id=category_id,
        q=q,
        min_price=min_price,
        max_price=max_price,
        currency=currency,
        sort=sort,
        page=page,
        limit=limit,
    )


@router.get("/me", response_model=ProductOwnerListResponse)
async def list_my_products(
    request: Request,
    status_filter: Optional[ProductStatus] = Query(None, alias="status"),
    category_id: Optional[uuid.UUID] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    bearer_token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    service = ProductService(db)
    return await service.get_my_products(
        bearer_token=bearer_token,
        status_filter=status_filter,
        category_id=category_id,
        page=page,
        limit=limit,
    )


@router.get("/{product_id}", response_model=ProductDetail)
async def get_product(
    product_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    service = ProductService(db)
    return await service.get_product_detail(product_id)


@router.delete("/{product_id}", response_model=ProductDeleteResponse)
async def delete_product(
    product_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    bearer_token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    service = ProductService(db)
    return await service.delete_product(product_id, bearer_token)


@router.patch("/{product_id}", response_model=ProductRead)
async def update_product(
    product_id: uuid.UUID,
    data: ProductUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    bearer_token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    service = ProductService(db)
    return await service.update_product(product_id, data, bearer_token)


@router.delete(
    "/{product_id}/images/{image_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["products - images"],
)
async def delete_product_image(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    bearer_token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    service = ProductService(db)
    await service.delete_image(product_id, image_id, bearer_token)


@router.post(
    "/{product_id}/images/presign",
    response_model=PresignResponse,
    tags=["products - images"],
)
async def presign_image_upload(
    product_id: uuid.UUID,
    data: PresignRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    bearer_token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    service = ProductService(db)
    return await service.get_presign_url(product_id, data, bearer_token)


@router.post(
    "/{product_id}/images",
    response_model=list[ProductImageRead],
    status_code=status.HTTP_201_CREATED,
    tags=["products - images"],
)
async def add_product_images(
    product_id: uuid.UUID,
    data: ProductImagesCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    bearer_token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    service = ProductService(db)
    return await service.add_images(product_id, data, bearer_token)


@router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
async def create_product(
    data: ProductCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    bearer_token = request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    service = ProductService(db)
    return await service.create_product(data, bearer_token)

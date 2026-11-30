import uuid
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from pydantic import BaseModel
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
    TenantProductCount,
)
from app.enums.currency import Currency
from app.enums.product_status import ProductStatus
from app.services.product_service import ProductService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole

router = APIRouter(prefix="/products", tags=["products"])


@router.get("", response_model=ProductListResponse)
async def list_products(
    tenant_id: Optional[int] = Query(None),
    category_id: Optional[uuid.UUID] = Query(None),
    q: Optional[str] = Query(None, min_length=1, max_length=100),
    min_price: Optional[Decimal] = Query(None, gt=0),
    max_price: Optional[Decimal] = Query(None, gt=0),
    currency: Optional[Currency] = Query(None),
    sort: str = Query("newest", pattern="^(price_asc|price_desc|newest|popular|relevance)$"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    service = ProductService(db)
    return await service.get_products(
        tenant_id=tenant_id,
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
    status_filter: Optional[ProductStatus] = Query(None, alias="status"),
    category_id: Optional[uuid.UUID] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = ProductService(db)
    return await service.get_my_products(
        current_user=current_user,
        status_filter=status_filter,
        category_id=category_id,
        page=page,
        limit=limit,
    )


@router.get("/tenant-ids", response_model=list[int])
async def get_tenant_ids_by_category(
    category_name: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    service = ProductService(db)
    return await service.get_tenant_ids_by_category(category_name)


@router.get("/stats/tenant-ids", response_model=list[TenantProductCount])
async def count_products_by_tenant_ids(
    tenant_ids: str = Query("", description="IDs de boutiques séparés par des virgules"),
    db: AsyncSession = Depends(get_db),
):
    """Compte les produits actifs de chaque boutique (pour l'affichage vitrine)."""
    ids = [int(i) for i in tenant_ids.split(",") if i.strip().isdigit()]
    service = ProductService(db)
    return await service.count_products_by_tenant_ids(ids)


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
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = ProductService(db)
    return await service.delete_product(product_id, current_user)


@router.patch("/{product_id}", response_model=ProductRead)
async def update_product(
    product_id: uuid.UUID,
    data: ProductUpdate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = ProductService(db)
    return await service.update_product(product_id, data, current_user)


@router.delete(
    "/{product_id}/images/{image_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["products - images"],
)
async def delete_product_image(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = ProductService(db)
    await service.delete_image(product_id, image_id, current_user)


@router.post(
    "/{product_id}/images/upload",
    response_model=list[ProductImageRead],
    status_code=status.HTTP_201_CREATED,
    tags=["products - images"],
)
async def upload_product_images(
    product_id: uuid.UUID,
    files: list[UploadFile] = File(...),
    option_value: str | None = Form(None, description="Valeur d'option illustrée, ex. Rose"),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = ProductService(db)
    return await service.upload_images(product_id, files, current_user, option_value)


class ImageOptionUpdate(BaseModel):
    option_value: str | None = None


@router.patch("/{product_id}/images/{image_id}", response_model=ProductImageRead)
async def set_product_image_option(
    product_id: uuid.UUID,
    image_id: uuid.UUID,
    data: ImageOptionUpdate,
    current_user=Depends(require_roles(UserRole.owner)),
    db: AsyncSession = Depends(get_db),
):
    """Rattache la photo à une couleur (ou autre option) du produit, ou la rend commune."""
    return await ProductService(db).set_image_option(product_id, image_id, data.option_value, current_user)


@router.post(
    "/{product_id}/images",
    response_model=list[ProductImageRead],
    status_code=status.HTTP_201_CREATED,
    tags=["products - images"],
)
async def add_product_images(
    product_id: uuid.UUID,
    data: ProductImagesCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = ProductService(db)
    return await service.add_images(product_id, data, current_user)


@router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
async def create_product(
    data: ProductCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = ProductService(db)
    return await service.create_product(data, current_user)

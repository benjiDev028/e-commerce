from fastapi import APIRouter, Depends, Query, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.tenant import TenantCreate, TenantNotificationContact, TenantPublicListResponse, TenantRead, TenantPublicRead, TenantUpdateOwner
from app.services.tenant_service import TenantService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole

router = APIRouter(prefix="/tenants", tags=["tenants"])


@router.get("/public", response_model=TenantPublicListResponse)
async def list_public_tenants(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=100, ge=1, le=200),
    category: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    service = TenantService(db)
    return await service.list_public_tenants(page=page, limit=limit, category=category)


@router.get("/{tenant_id}/public", response_model=TenantPublicRead)
async def get_public_tenant(
    tenant_id: int,
    db: AsyncSession = Depends(get_db),
):
    service = TenantService(db)
    return await service.get_public_tenant(tenant_id)


@router.get("/{tenant_id}/notification-contact", response_model=TenantNotificationContact)
async def get_notification_contact(
    tenant_id: int,
    db: AsyncSession = Depends(get_db),
):
    service = TenantService(db)
    return await service.get_notification_contact(tenant_id)


@router.post("/create", response_model=TenantRead)
async def create_tenant(
    tenant_data: TenantCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = TenantService(db)
    return await service.create_tenant(tenant_data, current_user)

@router.get("/me", response_model=TenantRead)
async def get_my_tenant(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = TenantService(db)
    return await service.get_tenant(current_user["user_id"])

@router.patch("/me", response_model=TenantRead)
async def update_my_tenant(
    tenant_data: TenantUpdateOwner,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = TenantService(db)
    return await service.update_tenant_by_owner(
        current_user["user_id"],
        tenant_data
    )

@router.post("/me/logo", response_model=TenantRead)
async def upload_logo(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = TenantService(db)
    return await service.upload_logo(current_user["user_id"], file)

@router.post("/me/banner", response_model=TenantRead)
async def upload_banner(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = TenantService(db)
    return await service.upload_banner(current_user["user_id"], file)

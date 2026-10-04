from fastapi import APIRouter, Depends, Query, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.tenant import TenantInvoiceProfile, TenantNotificationContact, TenantPublicListResponse, TenantRead, TenantPublicRead, TenantUpdateOwner
from app.services.tenant_service import TenantService
from app.core.dependencies.auth import require_roles
from app.core.dependencies.internal import require_internal_key
from app.enums.user_role import UserRole

router = APIRouter(prefix="/tenants", tags=["tenants"])


@router.get("/public", response_model=TenantPublicListResponse)
async def list_public_tenants(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=100, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    service = TenantService(db)
    return await service.list_public_tenants(page=page, limit=limit)


@router.get("/{tenant_id}/public", response_model=TenantPublicRead)
async def get_public_tenant(
    tenant_id: int,
    db: AsyncSession = Depends(get_db),
):
    service = TenantService(db)
    return await service.get_public_tenant(tenant_id)


@router.get(
    "/{tenant_id}/notification-contact",
    response_model=TenantNotificationContact,
    include_in_schema=False,
)
async def get_notification_contact(
    tenant_id: int,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
):
    """Service-to-service uniquement (order, payment) : expose l'email de l'owner."""
    service = TenantService(db)
    return await service.get_notification_contact(tenant_id)


@router.get("/{tenant_id}/invoice-profile", response_model=TenantInvoiceProfile)
async def get_invoice_profile(
    tenant_id: int,
    _: None = Depends(require_internal_key),
    db: AsyncSession = Depends(get_db),
):
    """Service-to-service uniquement (order) : identité du vendeur pour les factures."""
    return await TenantService(db).get_invoice_profile(tenant_id)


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

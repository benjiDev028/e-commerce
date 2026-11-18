from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from typing import Optional

from app.db.database import get_db
from app.db.schemas.tenant import TenantRead, TenantUpdateStatus, TenantListResponse, TenantStatsResponse
from app.services.admin_service import AdminService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole
from app.enums.account_status import AccountStatus


router = APIRouter(prefix="/admin/tenants", tags=["admin"])


@router.get("", response_model=TenantListResponse)
async def list_tenants(
    status: Optional[AccountStatus] = Query(None),
    user_id: Optional[UUID] = Query(None),
    q: Optional[str] = Query(None, description="Recherche sur le nom / la description"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.get_all_tenants(status, user_id, page, limit, search=q)


@router.get("/stats", response_model=TenantStatsResponse)
async def get_stats(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.get_stats()


@router.get("/{tenant_id}", response_model=TenantRead)
async def get_tenant(
    tenant_id: int,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.get_tenant_by_id(tenant_id)


@router.get("/{user_id}/closure-check")
async def closure_check(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    """Raisons qui empêchent de fermer la boutique (liste vide = fermeture possible)."""
    return await AdminService(db).get_closure_check(user_id)


@router.get("/{user_id}/shop-status")
async def shop_status(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    """État de la boutique d'un compte (404 = aucune). Utilisé avant de supprimer un compte."""
    return await AdminService(db).get_shop_status(user_id)


@router.patch("/{user_id}/status", response_model=TenantRead)
async def update_tenant_status(
    user_id: UUID,
    tenant_data: TenantUpdateStatus,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.update_tenant_status_by_admin(user_id, tenant_data)


from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.db.database import get_db
from app.db.schemas.tenant import TenantRead, TenantUpdateStatus
from app.services.admin_service import AdminService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole


router = APIRouter(prefix="/admin/tenants", tags=["admin"])


@router.patch("/{user_id}/status", response_model=TenantRead)
async def update_tenant_status(
    user_id: UUID,
    tenant_data: TenantUpdateStatus,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.admin)),
):
    service = AdminService(db)
    return await service.update_tenant_status_by_admin(user_id, tenant_data)


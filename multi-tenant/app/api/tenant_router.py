from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.tenant import TenantCreate, TenantRead
from app.services.tenant_service import TenantService
from app.core.dependencies.auth import require_roles
from app.enums.user_role import UserRole

router = APIRouter(prefix="/tenants", tags=["tenants"])


@router.post("/create", response_model=TenantRead)
async def create_tenant(
    tenant_data: TenantCreate,
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = TenantService(db)
    return await service.create_tenant(tenant_data, current_user["user_id"])

@router.get("/me", response_model=TenantRead)
async def get_my_tenant(
    db: AsyncSession = Depends(get_db),
    current_user=Depends(require_roles(UserRole.owner)),
):
    service = TenantService(db)
    return await service.get_tenant(current_user["user_id"])
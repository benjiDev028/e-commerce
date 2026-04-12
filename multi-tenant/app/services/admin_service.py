from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.tenant import TenantRead, TenantUpdateStatus
from app.repositories.admin_repository import AdminRepository
from app.core.logging import get_logger

logger = get_logger("admin_tenant_service")


class AdminService:
    def __init__(self, db: AsyncSession):
        self.repo = AdminRepository(db)

    async def update_tenant_status_by_admin(self, user_id: UUID, tenant_data: TenantUpdateStatus) -> TenantRead:
        logger.info(f"Update tenant status user_id={user_id} status={tenant_data.status}")

        tenant = await self.repo.get_tenant_by_user_id(user_id)

        if not tenant : 
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )
        tenant.status = tenant_data.status

        updated = await self.repo.update(tenant)
        return TenantRead.model_validate(updated)

    
    




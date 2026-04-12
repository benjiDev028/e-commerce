from uuid import UUID
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.tenant import TenantRead, TenantUpdateStatus, TenantListResponse, TenantStatsResponse
from app.enums.account_status import AccountStatus
from app.repositories.admin_repository import AdminRepository
from app.core.logging import get_logger

logger = get_logger("admin_tenant_service")


class AdminService:
    def __init__(self, db: AsyncSession):
        self.repo = AdminRepository(db)

    async def get_all_tenants(
        self,
        status: Optional[AccountStatus],
        user_id: Optional[UUID],
        page: int,
        limit: int,
    ) -> TenantListResponse:
        logger.info(f"get_all_tenants status={status} user_id={user_id} page={page} limit={limit}")
        tenants, total = await self.repo.get_all_paginated(status, user_id, page, limit)
        return TenantListResponse(
            data=[TenantRead.model_validate(t) for t in tenants],
            total=total,
            page=page,
            limit=limit,
        )

    async def get_stats(self) -> TenantStatsResponse:
        logger.info("get_stats")
        stats = await self.repo.get_stats()
        return TenantStatsResponse(**stats)

    async def get_tenant_by_id(self, tenant_id: int) -> TenantRead:
        logger.info(f"get_tenant_by_id tenant_id={tenant_id}")
        tenant = await self.repo.get_by_id(tenant_id)
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )
        return TenantRead.model_validate(tenant)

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

    
    




from uuid import UUID
from typing import Optional
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.tenant import TenantRead, TenantUpdateStatus, TenantListResponse, TenantStatsResponse
from app.db.schemas.shop_application import (
    ShopApplicationListResponse,
    ShopApplicationRead,
    ShopApplicationReview,
    ShopApplicationStats,
)
from app.enums.account_status import AccountStatus
from app.enums.application_status import ApplicationStatus
from app.db.models.tenant import Tenant
from app.core.notification_client import NotificationClient
from app.core.user_client import UserClient
from app.repositories.admin_repository import AdminRepository
from app.repositories.shop_application_repository import ShopApplicationRepository
from app.core.logging import get_logger

logger = get_logger("admin_tenant_service")


class AdminService:
    def __init__(self, db: AsyncSession):
        self.repo = AdminRepository(db)
        self.app_repo = ShopApplicationRepository(db)
        self.notifications = NotificationClient()
        self.users = UserClient()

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
        previous_status = tenant.status.value if hasattr(tenant.status, "value") else str(tenant.status)
        tenant.status = tenant_data.status

        updated = await self.repo.update(tenant)
        updated_status = updated.status.value if hasattr(updated.status, "value") else str(updated.status)
        if previous_status != updated_status:
            owner = await self.users.get_user_contact(updated.user_id)
            owner_name = None
            if owner:
                owner_name = " ".join(part for part in [owner.first_name, owner.last_name] if part) or None
                await self.notifications.send_tenant_status_changed(
                    tenant=updated,
                    owner_email=str(owner.email),
                    owner_name=owner_name,
                    previous_status=previous_status,
                )
        return TenantRead.model_validate(updated)

    async def delete_tenant(self, tenant_id: int) -> None:
        logger.info(f"delete_tenant tenant_id={tenant_id}")
        tenant = await self.repo.get_by_id(tenant_id)
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        await self.repo.delete(tenant_id)

    # ── Shop applications ──────────────────────────────────────────────────────

    async def list_shop_applications(
        self,
        app_status: Optional[ApplicationStatus],
        page: int,
        limit: int,
    ) -> ShopApplicationListResponse:
        logger.info(f"list_shop_applications status={app_status} page={page} limit={limit}")
        applications, total = await self.app_repo.get_all_paginated(app_status, page, limit)
        return ShopApplicationListResponse(
            data=[ShopApplicationRead.model_validate(a) for a in applications],
            total=total,
            page=page,
            limit=limit,
        )

    async def get_shop_application_stats(self) -> ShopApplicationStats:
        logger.info("get_shop_application_stats")
        stats = await self.app_repo.get_stats()
        return ShopApplicationStats(**stats)

    async def get_shop_application_by_id(self, app_id: int) -> ShopApplicationRead:
        logger.info(f"get_shop_application_by_id app_id={app_id}")
        application = await self.app_repo.get_by_id(app_id)
        if not application:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found")
        return ShopApplicationRead.model_validate(application)

    async def review_shop_application(
        self,
        app_id: int,
        review_data: ShopApplicationReview,
        admin_user: dict,
    ) -> ShopApplicationRead:
        logger.info(f"review_shop_application app_id={app_id} status={review_data.status} admin={admin_user['user_id']}")

        application = await self.app_repo.get_by_id(app_id)
        if not application:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found")

        if application.status != ApplicationStatus.pending:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cette demande a déjà été traitée",
            )

        if review_data.status == ApplicationStatus.rejected and not review_data.admin_notes:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Les notes admin sont obligatoires pour un refus",
            )

        application.status = review_data.status
        application.admin_notes = review_data.admin_notes
        application.reviewed_by = admin_user["user_id"]
        application.reviewed_at = datetime.now(timezone.utc)

        owner = await self.users.get_user_contact(application.user_id)
        owner_email = str(owner.email) if owner else None
        owner_name = (
            " ".join(part for part in [owner.first_name, owner.last_name] if part) or None
            if owner else None
        )

        if review_data.status == ApplicationStatus.approved:
            # Promouvoir le user en owner (idempotent si déjà owner)
            await self.users.promote_to_owner(application.user_id)

            # Créer le tenant
            tenant = Tenant(
                user_id=application.user_id,
                name=application.shop_name,
                description=application.description,
                categories=application.categories,
                status=AccountStatus.active,
            )
            self.app_repo.db.add(tenant)
            await self.app_repo.db.flush()
            application.tenant_id = tenant.id

            await self.notifications.send_application_approved(
                application=application,
                owner_email=owner_email,
                owner_name=owner_name,
            )
        else:
            await self.notifications.send_application_rejected(
                application=application,
                owner_email=owner_email,
                owner_name=owner_name,
            )

        updated = await self.app_repo.update(application)
        return ShopApplicationRead.model_validate(updated)

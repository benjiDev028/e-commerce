from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.shop_application import ShopApplication
from app.db.schemas.shop_application import (
    ShopApplicationCreate,
    ShopApplicationListResponse,
    ShopApplicationRead,
)
from app.enums.application_status import ApplicationStatus
from app.repositories.shop_application_repository import ShopApplicationRepository
from app.repositories.tenant_repository import TenantRepository
from app.enums.account_status import AccountStatus
from app.core.notification_client import NotificationClient
from app.core.logging import get_logger

logger = get_logger("shop_application_service")


class ShopApplicationService:
    def __init__(self, db: AsyncSession):
        self.repo = ShopApplicationRepository(db)
        self.tenant_repo = TenantRepository(db)
        self.notifications = NotificationClient()

    async def submit_application(
        self, data: ShopApplicationCreate, current_user: dict
    ) -> ShopApplicationRead:
        user_id = current_user["user_id"]
        logger.info(f"submit_application user_id={user_id}")

        # Vérifier qu'il n'a pas déjà une application pending
        existing_pending = await self.repo.get_pending_by_user_id(user_id)
        if existing_pending:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Vous avez déjà une demande en cours d'examen",
            )

        # Vérifier qu'il n'a pas déjà un tenant actif
        existing_tenant = await self.tenant_repo.get_active_by_user_id(user_id)
        if existing_tenant and existing_tenant.status == AccountStatus.active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Vous avez déjà une boutique active",
            )

        application = ShopApplication(
            user_id=user_id,
            shop_name=data.shop_name,
            description=data.description,
            categories=data.categories,
            business_type=data.business_type,
            motivation=data.motivation,
            phone=data.phone,
            website=data.website,
            status=ApplicationStatus.pending,
        )
        created = await self.repo.create(application)

        await self.notifications.send_application_received(
            application=created,
            owner_email=current_user.get("email"),
        )

        return ShopApplicationRead.model_validate(created)

    async def get_my_applications(self, user_id: UUID) -> list[ShopApplicationRead]:
        logger.info(f"get_my_applications user_id={user_id}")
        applications = await self.repo.get_all_by_user_id(user_id)
        return [ShopApplicationRead.model_validate(a) for a in applications]

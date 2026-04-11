from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.tenant import TenantCreate, TenantRead
from app.enums.account_status import AccountStatus
from app.db.models.tenant import Tenant
from app.repositories.tenant_repository import TenantRepository
from app.core.logging import get_logger

logger = get_logger("tenant_service")


class TenantService:
    def __init__(self, db: AsyncSession):
        self.repo = TenantRepository(db)

    async def create_tenant(self, tenant_data: TenantCreate, current_user_id: UUID) -> TenantRead:
        """
        Création d'un tenant
        """
        logger.info(
            f"Création tenant: name={tenant_data.name} user_id={current_user_id}"
        )

        existing_tenant = await self.repo.get_active_by_user_id(current_user_id)

        if existing_tenant:
            logger.warning(
                f"User_id déjà associé à un tenant : user_id={current_user_id}"
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="User already has an active tenant"
            )

        tenant = Tenant(
            user_id=current_user_id,
            name=tenant_data.name,
            description=tenant_data.description,
            status=AccountStatus.pending,
        )

        try:
            created = await self.repo.create(tenant)
        except ValueError as e:
            logger.warning(f"Conflict lors de la création du tenant: {e}")
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=str(e)
            )

        return TenantRead.model_validate(created)
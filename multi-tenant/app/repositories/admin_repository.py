from uuid import UUID

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.tenant import Tenant
from app.enums.account_status import AccountStatus
from app.core.logging import get_logger

logger = get_logger("admin_tenant_repository")


class AdminRepository:
    """
    Repository pour gérer les interactions avec la table tenants.
    """

    def __init__(self, db: AsyncSession):
        self.db = db


    
    async def get_by_id(self, id: int) -> Tenant | None:
        try:
            stmt = select(Tenant).where(Tenant.id == id)
            result = await self.db.execute(stmt)
            tenant = result.scalar_one_or_none()

            logger.debug(f"Recherche tenant id={id} -> {'trouvé' if tenant else 'non trouvé'}")
            return tenant

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id: {e}")
            raise RuntimeError("Database error while fetching tenant by id") from e

    async def get_active_by_user_id(self, user_id: UUID) -> Tenant | None:
        try:
            stmt = select(Tenant).where(
                Tenant.user_id == user_id,
                Tenant.status != AccountStatus.deleted,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_active_by_user_id: {e}")
            raise RuntimeError("Database error while fetching tenant by user_id") from e


    async def get_tenant_by_user_id(self,user_id) ->Tenant | None :
        try:
            stmt = select(Tenant).where(
                Tenant.user_id  ==user_id
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreu get tnant by user id {e}")
            raise


    async def update(self, tenant: Tenant) -> Tenant:
        try:
            await self.db.commit()
            await self.db.refresh(tenant)
            return tenant

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update tenant: {e}")
            raise
import json
from uuid import UUID

from sqlalchemy import cast, func, select
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.tenant import Tenant
from app.enums.account_status import AccountStatus
from app.core.logging import get_logger

logger = get_logger("tenant_repository")


class TenantRepository:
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

    async def get_active_by_id(self, id: int) -> Tenant | None:
        try:
            stmt = select(Tenant).where(
                Tenant.id == id,
                Tenant.status == AccountStatus.active,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_active_by_id: {e}")
            raise RuntimeError("Database error while fetching active tenant by id") from e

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



    async def get_all_active(self, limit: int, offset: int, category: str | None = None) -> tuple[list[Tenant], int]:
        try:
            filters = [Tenant.status == AccountStatus.active]
            if category:
                filters.append(
                    Tenant.categories.op("@>")(cast(json.dumps([category]), JSONB))
                )

            count_stmt = (
                select(func.count())
                .select_from(Tenant)
                .where(*filters)
            )
            total = int((await self.db.execute(count_stmt)).scalar_one())

            stmt = (
                select(Tenant)
                .where(*filters)
                .order_by(Tenant.name)
                .limit(limit)
                .offset(offset)
            )
            result = await self.db.execute(stmt)
            tenants = list(result.scalars().all())
            return tenants, total

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all_active: {e}")
            raise RuntimeError("Database error while fetching active tenants") from e

    async def update(self, tenant:Tenant) -> Tenant :
        try:         
            await self.db.commit()
            await self.db.refresh(tenant)
            return tenant
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update tenant: {e}")
            raise

    async def create(self, tenant: Tenant) -> Tenant:
        try:
            self.db.add(tenant)
            await self.db.commit()
            await self.db.refresh(tenant)

            logger.info(f"Tenant créé id={tenant.id} name={tenant.name}")
            return tenant

        except IntegrityError as e:
            await self.db.rollback()
            logger.warning(
                f"Erreur create tenant (possible duplicate) "
                f"name={tenant.name} user_id={tenant.user_id} error={e}"
            )
            raise ValueError("Tenant with this name already exists for the user") from e

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create tenant: {e}")
            raise RuntimeError("Database error while creating tenant") from e
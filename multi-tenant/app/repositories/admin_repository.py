from uuid import UUID
from typing import Optional

from sqlalchemy import select, func, or_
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

    async def name_taken(self, name: str, exclude_user_id: UUID | None = None) -> bool:
        """Nom déjà porté par une boutique (même fermée), sans tenir compte de la casse."""
        stmt = select(Tenant.id).where(func.lower(func.trim(Tenant.name)) == name.strip().lower())
        if exclude_user_id is not None:
            stmt = stmt.where(Tenant.user_id != exclude_user_id)
        return (await self.db.execute(stmt.limit(1))).first() is not None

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
            # Plusieurs boutiques possibles pour un compte (anciennes recréations) :
            # la boutique ouverte d'abord, sinon la plus récente.
            stmt = (
                select(Tenant)
                .where(Tenant.user_id == user_id)
                .order_by(Tenant.status == AccountStatus.deleted, Tenant.id.desc())
                .limit(1)
            )
            result = await self.db.execute(stmt)
            return result.scalars().first()
        except SQLAlchemyError as e:
            logger.error(f"Erreu get tnant by user id {e}")
            raise


    async def get_closed_by_user_id(self, user_id) -> Tenant | None:
        """Ancienne boutique fermée du compte (la plus récente), à rouvrir."""
        stmt = (
            select(Tenant)
            .where(Tenant.user_id == user_id, Tenant.status == AccountStatus.deleted)
            .order_by(Tenant.id.desc())
            .limit(1)
        )
        return (await self.db.execute(stmt)).scalars().first()

    async def get_stats(self) -> dict[str, int]:
        try:
            stmt = select(Tenant.status, func.count().label("count")).group_by(Tenant.status)
            result = await self.db.execute(stmt)
            rows = result.all()

            counts = {row.status: row.count for row in rows}
            total = sum(counts.values())
            logger.debug(f"get_stats counts={counts} total={total}")
            return {
                "total": total,
                "active": counts.get(AccountStatus.active, 0),
                "pending": counts.get(AccountStatus.pending, 0),
                "suspended": counts.get(AccountStatus.suspended, 0),
                "deleted": counts.get(AccountStatus.deleted, 0),
            }

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_stats: {e}")
            raise RuntimeError("Database error while fetching tenant stats") from e

    async def get_all_paginated(
        self,
        status: Optional[AccountStatus],
        user_id: Optional[UUID],
        page: int,
        limit: int,
        search: Optional[str] = None,
    ) -> tuple[list[Tenant], int]:
        try:
            stmt = select(Tenant)
            if status is not None:
                stmt = stmt.where(Tenant.status == status)
            if user_id is not None:
                stmt = stmt.where(Tenant.user_id == user_id)
            if search:
                pattern = f"%{search.strip()}%"
                stmt = stmt.where(
                    or_(Tenant.name.ilike(pattern), Tenant.description.ilike(pattern))
                )

            count_stmt = select(func.count()).select_from(stmt.subquery())
            total_result = await self.db.execute(count_stmt)
            total = total_result.scalar_one()

            stmt = stmt.offset((page - 1) * limit).limit(limit)
            result = await self.db.execute(stmt)
            tenants = list(result.scalars().all())

            logger.debug(f"get_all_paginated status={status} user_id={user_id} search={search} page={page} limit={limit} total={total}")
            return tenants, total

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all_paginated: {e}")
            raise RuntimeError("Database error while fetching tenants") from e

    async def update(self, tenant: Tenant) -> Tenant:
        try:
            await self.db.commit()
            await self.db.refresh(tenant)
            return tenant

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update tenant: {e}")
            raise
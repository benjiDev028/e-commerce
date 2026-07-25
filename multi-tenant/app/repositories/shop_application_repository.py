from typing import Optional
import uuid

from sqlalchemy import select, func
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.shop_application import ShopApplication
from app.enums.application_status import ApplicationStatus
from app.core.logging import get_logger

logger = get_logger("shop_application_repository")


class ShopApplicationRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, application: ShopApplication) -> ShopApplication:
        try:
            self.db.add(application)
            await self.db.commit()
            await self.db.refresh(application)
            return application
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create application: {e}")
            raise

    async def get_by_id(self, id: int) -> ShopApplication | None:
        try:
            stmt = select(ShopApplication).where(ShopApplication.id == id)
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id: {e}")
            raise

    async def get_pending_by_user_id(self, user_id: uuid.UUID) -> ShopApplication | None:
        try:
            stmt = select(ShopApplication).where(
                ShopApplication.user_id == user_id,
                ShopApplication.status == ApplicationStatus.pending,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_pending_by_user_id: {e}")
            raise

    async def get_all_by_user_id(self, user_id: uuid.UUID) -> list[ShopApplication]:
        try:
            stmt = (
                select(ShopApplication)
                .where(ShopApplication.user_id == user_id)
                .order_by(ShopApplication.created_at.desc())
            )
            result = await self.db.execute(stmt)
            return list(result.scalars().all())
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all_by_user_id: {e}")
            raise

    async def get_all_paginated(
        self,
        status: Optional[ApplicationStatus],
        page: int,
        limit: int,
    ) -> tuple[list[ShopApplication], int]:
        try:
            stmt = select(ShopApplication).order_by(ShopApplication.created_at.desc())
            if status is not None:
                stmt = stmt.where(ShopApplication.status == status)

            count_stmt = select(func.count()).select_from(stmt.subquery())
            total = (await self.db.execute(count_stmt)).scalar_one()

            stmt = stmt.offset((page - 1) * limit).limit(limit)
            result = await self.db.execute(stmt)
            return list(result.scalars().all()), total
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all_paginated: {e}")
            raise

    async def get_pending_count(self) -> int:
        try:
            stmt = select(func.count()).where(ShopApplication.status == ApplicationStatus.pending)
            result = await self.db.execute(stmt)
            return result.scalar_one()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_pending_count: {e}")
            raise

    async def get_stats(self) -> dict:
        try:
            stmt = (
                select(ShopApplication.status, func.count().label("count"))
                .group_by(ShopApplication.status)
            )
            result = await self.db.execute(stmt)
            counts = {row.status: row.count for row in result.all()}
            total = sum(counts.values())
            return {
                "total": total,
                "pending": counts.get(ApplicationStatus.pending, 0),
                "approved": counts.get(ApplicationStatus.approved, 0),
                "rejected": counts.get(ApplicationStatus.rejected, 0),
            }
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_stats: {e}")
            raise

    async def update(self, application: ShopApplication) -> ShopApplication:
        try:
            await self.db.commit()
            await self.db.refresh(application)
            return application
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update application: {e}")
            raise

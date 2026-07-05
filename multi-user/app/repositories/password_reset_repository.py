from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.db.models.password_reset import PasswordReset
from app.core.logging import get_logger

logger = get_logger("password_reset_repository")


class PasswordResetRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, reset: PasswordReset) -> PasswordReset:
        try:
            self.db.add(reset)
            await self.db.commit()
            await self.db.refresh(reset)
            logger.info(f"PasswordReset created user_id={reset.user_id}")
            return reset
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error create password_reset: {e}")
            raise RuntimeError("Database error while creating password reset") from e

    async def get_valid(self, user_id, code_hash: str) -> PasswordReset | None:
        """Retourne un token valide (non utilisé) pour cet user + code_hash."""
        try:
            from datetime import datetime, timezone
            stmt = select(PasswordReset).where(
                PasswordReset.user_id == user_id,
                PasswordReset.code_hash == code_hash,
                PasswordReset.is_used == False,
                PasswordReset.expires_at > datetime.now(timezone.utc),
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Error get_valid password_reset: {e}")
            raise RuntimeError("Database error while fetching password reset") from e

    async def mark_used(self, reset: PasswordReset) -> None:
        try:
            reset.is_used = True
            await self.db.commit()
            logger.info(f"PasswordReset marked used user_id={reset.user_id}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error mark_used password_reset: {e}")
            raise RuntimeError("Database error while updating password reset") from e

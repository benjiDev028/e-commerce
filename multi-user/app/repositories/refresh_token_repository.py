from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError, IntegrityError

from app.db.models.refresh_token import RefreshToken
from app.core.logging import get_logger

logger = get_logger("refresh_token_repository")


class RefreshTokenRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    # -------------------------
    # GET BY HASH
    # -------------------------
    async def get_by_hash(self, token_hash: str) -> RefreshToken | None:
        try:
            stmt = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
            result = await self.db.execute(stmt)
            token = result.scalar_one_or_none()

            logger.debug(f"Refresh token lookup -> {'found' if token else 'not found'}")

            return token

        except SQLAlchemyError as e:
            logger.error(f"Error get_by_hash: {e}")
            raise RuntimeError("Database error while fetching refresh token") from e

    # -------------------------
    # CREATE
    # -------------------------
    async def create(self, token: RefreshToken) -> RefreshToken:
        try:
            self.db.add(token)
            await self.db.commit()
            await self.db.refresh(token)

            logger.info(f"Refresh token created user_id={token.user_id}")

            return token

        except IntegrityError:
            await self.db.rollback()
            logger.warning("Duplicate refresh token attempt")
            raise RuntimeError("Refresh token already exists")

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error create refresh token: {e}")
            raise RuntimeError("Database error while creating refresh token") from e

    # -------------------------
    # UPDATE (REVOKE)
    # -------------------------
    async def revoke(self, token: RefreshToken) -> None:
        try:
            token.is_revoked = True
            await self.db.commit()

            logger.info(f"Refresh token revoked user_id={token.user_id}")

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error revoke token: {e}")
            raise RuntimeError("Database error while revoking token") from e

    # -------------------------
    # REVOKE ALL (toutes les sessions d'un utilisateur)
    # -------------------------
    async def revoke_all_for_user(self, user_id) -> None:
        try:
            await self.db.execute(
                update(RefreshToken)
                .where(RefreshToken.user_id == user_id, RefreshToken.is_revoked == False)  # noqa: E712
                .values(is_revoked=True)
            )
            await self.db.commit()
            logger.info(f"All refresh tokens revoked user_id={user_id}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error revoke_all_for_user: {e}")
            raise RuntimeError("Database error while revoking tokens") from e

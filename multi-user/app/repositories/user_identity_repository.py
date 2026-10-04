from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.db.models.user import User
from app.db.models.user_identity import UserIdentity

logger = get_logger("user_identity_repository")


class UserIdentityRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_provider(self, provider: str, provider_user_id: str) -> UserIdentity | None:
        try:
            stmt = select(UserIdentity).where(
                UserIdentity.provider == provider,
                UserIdentity.provider_user_id == provider_user_id,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_provider: {e}")
            raise RuntimeError("Database error while fetching identity") from e

    async def list_providers(self, user_id) -> list[str]:
        try:
            stmt = select(UserIdentity.provider).where(UserIdentity.user_id == user_id)
            result = await self.db.execute(stmt)
            return sorted(set(result.scalars().all()))
        except SQLAlchemyError as e:
            logger.error(f"Erreur list_providers: {e}")
            raise RuntimeError("Database error while listing identities") from e

    async def link(self, identity: UserIdentity, user: User | None = None) -> UserIdentity:
        """Enregistre l'identité (et l'utilisateur s'il est nouveau) dans une seule transaction."""
        try:
            if user is not None:
                self.db.add(user)
                await self.db.flush()  # user.id disponible
                identity.user_id = user.id
            self.db.add(identity)
            await self.db.commit()
            await self.db.refresh(identity)
            if user is not None:
                await self.db.refresh(user)
            logger.info(f"Identity linked provider={identity.provider} user_id={identity.user_id}")
            return identity
        except IntegrityError as e:
            # Course : même compte Google lié en parallèle, ou email déjà pris.
            await self.db.rollback()
            logger.warning(f"Identity link conflict provider={identity.provider}: {e.orig}")
            raise
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur link identity: {e}")
            raise RuntimeError("Database error while linking identity") from e

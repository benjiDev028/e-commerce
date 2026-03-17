# app/repositories/user_repository.py
import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from app.db.models.user import User

logger = logging.getLogger("user_repository")

class UserRepository:
    """
    Repository pour gérer les interactions avec la table users.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_email(self, email: str) -> User | None:
        """
        Récupère un utilisateur par email.
        """
        try:
            result = await self.db.execute(select(User).where(User.email == email))
            user = result.scalars().first()
            logger.info(f"Recherche user email={email} -> {'trouvé' if user else 'non trouvé'}")
            return user
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_email: {e}")
            return None

    async def create(self, user: User) -> User:
        """
        Crée un nouvel utilisateur.
        """
        try:
            self.db.add(user)
            await self.db.commit()
            await self.db.refresh(user)
            logger.info(f"Utilisateur créé: {user.email} (id={user.id})")
            return user
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create user {user.email}: {e}")
            raise

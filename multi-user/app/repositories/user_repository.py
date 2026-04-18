# app/repositories/user_repository.py

from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from sqlalchemy import select, func
from app.db.models.user import User
from app.core.logging import get_logger

logger = get_logger("user_repository")


class UserRepository:
    """
    Repository pour gérer les interactions avec la table users.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # -------------------------
    # GET BY EMAIL
    # -------------------------
    async def get_by_email(self, email: str) -> User | None:
        try:
            stmt = select(User).where(User.email == email)
            result = await self.db.execute(stmt)
            user = result.scalar_one_or_none()

            masked = f"***{email[-4:]}" if len(email) >= 4 else "***"
            logger.debug(f"Recherche user email={masked} -> {'trouvé' if user else 'non trouvé'}")

            return user

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_email: {e}")
            raise RuntimeError("Database error while fetching user by email") from e

    # -------------------------
    # GET BY ID
    # -------------------------
    async def get_by_id(self, user_id: UUID) -> User | None:
        try:
            stmt = select(User).where(User.id == user_id)
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id: {e}")
            raise RuntimeError("Database error while fetching user by id") from e

    # -------------------------
    # CREATE USER
    # -------------------------
    async def create(self, user: User) -> User:
        try:
            self.db.add(user)
            await self.db.commit()
            await self.db.refresh(user)

            logger.info(f"Utilisateur créé id={user.id}")

            return user

        except IntegrityError:
            await self.db.rollback()
            logger.warning("Tentative de création avec email déjà existant")
            raise RuntimeError("User already exists")

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create user: {e}")
            raise RuntimeError("Database error while creating user") from e
        
    # -------------------------
    # GET ALL USERS
    # -------------------------
    async def get_all(self, limit: int = 50, offset: int = 0) -> tuple[list[User], int]:
        try:
            count_stmt = select(func.count()).select_from(User)
            count_result = await self.db.execute(count_stmt)
            total = count_result.scalar()

            stmt = select(User).limit(limit).offset(offset)
            result = await self.db.execute(stmt)
            return list(result.scalars().all()), total
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all: {e}")
            raise RuntimeError("Database error while fetching all users") from e

    # -------------------------
    # UPDATE USER
    # -------------------------
    async def update(self, user: User) -> User:
        try:
            await self.db.commit()
            await self.db.refresh(user)
            logger.info(f"Utilisateur mis à jour id={user.id}")
            return user
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update user: {e}")
            raise RuntimeError("Database error while updating user") from e
    # =========================
    # DELETE USER
    # =========================
    async def delete(self, user: User):
        try:
            await self.db.delete(user)
            await self.db.commit()
            logger.info(f"Utilisateur supprimé id={user.id}")

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur delete user: {e}")
            raise RuntimeError("Database error while deleting user") from e

    # -------------------------
    # GET ALL USERS
    # -------------------------
    async def list_users(self,role: str , limit: int = 50, offset: int = 0) -> tuple[list[User], int]:
        try:
            count_stmt = select(func.count()).select_from(User)
            count_result = await self.db.execute(count_stmt)
            total = count_result.scalar()

            stmt = select(User).limit(limit).offset(offset)
            stmt = stmt.where(User.role == role)
            result = await self.db.execute(stmt)
            return list(result.scalars().all()), total
        except SQLAlchemyError as e:
            logger.error(f"Erreur list_users: {e}")
            raise RuntimeError("Database error while fetching users") from e
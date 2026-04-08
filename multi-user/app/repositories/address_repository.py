# app/repositories/address_repository.py
import logging
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.exc import SQLAlchemyError

from app.db.models.address import UserAddress

logger = logging.getLogger("address_repository")


class AddressRepository:
    """Repository pour gérer les interactions avec la table user_addresses."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, address: UserAddress) -> UserAddress:
        """Crée une nouvelle adresse."""
        try:
            self.db.add(address)
            await self.db.commit()
            await self.db.refresh(address)
            logger.info(f"Adresse créée: {address.id} (user={address.user_id})")
            return address
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur création adresse: {e}")
            raise

    async def get_by_id(self, address_id: UUID) -> UserAddress | None:
        """Récupère une adresse par son ID."""
        try:
            result = await self.db.execute(
                select(UserAddress).where(UserAddress.id == address_id)
            )
            return result.scalars().first()
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id: {e}")
            return None

    async def get_all_by_user(self, user_id: UUID, limit: int = 50, offset: int = 0) -> tuple[list[UserAddress], int]:
        """Récupère toutes les adresses d'un utilisateur avec pagination."""
        try:
            count_stmt = select(func.count()).select_from(UserAddress).where(UserAddress.user_id == user_id)
            count_result = await self.db.execute(count_stmt)
            total = count_result.scalar()

            stmt = select(UserAddress).where(UserAddress.user_id == user_id).limit(limit).offset(offset)
            result = await self.db.execute(stmt)
            return list(result.scalars().all()), total
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all_by_user: {e}")
            return [], 0

    async def update(self, address: UserAddress) -> UserAddress:
        """Met à jour une adresse existante."""
        try:
            await self.db.commit()
            await self.db.refresh(address)
            logger.info(f"Adresse mise à jour: {address.id}")
            return address
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update adresse: {e}")
            raise

    async def delete(self, address: UserAddress) -> None:
        """Supprime une adresse."""
        try:
            await self.db.delete(address)
            await self.db.commit()
            logger.info(f"Adresse supprimée: {address.id}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur delete adresse: {e}")
            raise

    async def reset_default(self, user_id: UUID) -> None:
        """Remet toutes les adresses de l'utilisateur à is_default=False."""
        try:
            result = await self.db.execute(
                select(UserAddress).where(
                    UserAddress.user_id == user_id,
                    UserAddress.is_default == True
                )
            )
            addresses = result.scalars().all()
            for addr in addresses:
                addr.is_default = False
            await self.db.commit()
            logger.info(f"Reset is_default pour user={user_id}")
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur reset_default: {e}")
            raise
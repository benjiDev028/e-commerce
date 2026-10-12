# app/services/address_service.py
import logging
from uuid import UUID, uuid4
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.address import UserAddress
from app.db.schemas.address import AddressCreate, AddressUpdate
from app.repositories.address_repository import AddressRepository

logger = logging.getLogger("address_service")


class AddressService:
    """Service pour la logique métier des adresses utilisateur."""

    def __init__(self, db: AsyncSession):
        self.repo = AddressRepository(db)

    async def create_address(self, user_id: UUID, data: AddressCreate) -> UserAddress:
        """Crée une nouvelle adresse pour un utilisateur."""
        logger.info(f"Création adresse pour user={user_id}")

        # Si c'est la première adresse ou si is_default=True, reset les autres
        if data.is_default:
            await self.repo.reset_default(user_id)

        address = UserAddress(
            id=uuid4(),
            user_id=user_id,
            label=data.label,
            street=data.street,
            number=data.number,
            city=data.city,
            commune=(data.commune or "").strip() or None,
            province=data.province,
            postal_code=data.postal_code,
            country_code=data.country_code,
            delivery_instructions=data.delivery_instructions,
            is_default=data.is_default,
        )

        return await self.repo.create(address)

    async def get_addresses(self, user_id: UUID, limit: int = 50, offset: int = 0) -> dict:
        """Récupère toutes les adresses d'un utilisateur avec pagination."""
        logger.info(f"Récupération adresses user={user_id} limit={limit} offset={offset}")
        
        addresses, total = await self.repo.get_all_by_user(user_id, limit=limit, offset=offset)
        
        total_pages = (total + limit - 1) // limit
        current_page = (offset // limit) + 1

        return {
            "data": addresses,
            "total": total,
            "limit": limit,
            "offset": offset,
            "page": current_page,
            "pages": total_pages
        }

    async def update_address(self, user_id: UUID, address_id: UUID, data: AddressUpdate) -> UserAddress:
        """Met à jour une adresse existante."""
        address = await self.repo.get_by_id(address_id)

        if not address:
            raise ValueError("Adresse introuvable")

        if address.user_id != user_id:
            raise PermissionError("Vous n'avez pas accès à cette adresse")

        # Si on définit comme défaut, reset les autres
        if data.is_default:
            await self.repo.reset_default(user_id)

        # Mise à jour des champs fournis
        if data.label is not None:
            address.label = data.label
        if data.street is not None:
            address.street = data.street
        if data.number is not None:
            address.number = data.number
        if data.city is not None:
            address.city = data.city
        if data.commune is not None:
            address.commune = data.commune.strip() or None
        if data.province is not None:
            address.province = data.province
        if data.postal_code is not None:
            address.postal_code = data.postal_code
        if data.country_code is not None:
            address.country_code = data.country_code
        if data.delivery_instructions is not None:
            address.delivery_instructions = data.delivery_instructions
        if data.is_default is not None:
            address.is_default = data.is_default

        return await self.repo.update(address)

    async def delete_address(self, user_id: UUID, address_id: UUID) -> None:
        """Supprime une adresse."""
        address = await self.repo.get_by_id(address_id)

        if not address:
            raise ValueError("Adresse introuvable")

        if address.user_id != user_id:
            raise PermissionError("Vous n'avez pas accès à cette adresse")

        await self.repo.delete(address)

    async def set_default(self, user_id: UUID, address_id: UUID) -> UserAddress:
        """Définit une adresse comme adresse par défaut."""
        address = await self.repo.get_by_id(address_id)

        if not address:
            raise ValueError("Adresse introuvable")

        if address.user_id != user_id:
            raise PermissionError("Vous n'avez pas accès à cette adresse")

        # Reset toutes les autres adresses
        await self.repo.reset_default(user_id)

        # Définir celle-ci comme défaut
        address.is_default = True
        return await self.repo.update(address)
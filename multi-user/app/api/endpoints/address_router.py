# app/api/endpoints/address_router.py
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, status, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.address import AddressCreate, AddressUpdate, AddressResponse
from app.services.address_service import AddressService
from app.db.database import get_db

router = APIRouter()
logger = logging.getLogger("address_api")


# -------------------------
# Créer une adresse
# -------------------------
@router.post("/{user_id}", response_model=AddressResponse, status_code=status.HTTP_201_CREATED)
async def create_address(user_id: UUID, data: AddressCreate, db: AsyncSession = Depends(get_db)):
    """Crée une nouvelle adresse pour un utilisateur."""
    service = AddressService(db)
    return await service.create_address(user_id, data)


# -------------------------
# Consulter toutes les adresses
# -------------------------
@router.get("/{user_id}")
async def get_addresses(
    user_id: UUID,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: AsyncSession = Depends(get_db)
):
    """Récupère toutes les adresses d'un utilisateur avec pagination."""
    service = AddressService(db)
    return await service.get_addresses(user_id, limit=limit, offset=offset)


# -------------------------
# Modifier une adresse
# -------------------------
@router.put("/{user_id}/{address_id}", response_model=AddressResponse)
async def update_address(user_id: UUID, address_id: UUID, data: AddressUpdate, db: AsyncSession = Depends(get_db)):
    """Met à jour une adresse existante."""
    service = AddressService(db)
    return await service.update_address(user_id, address_id, data)


# -------------------------
# Supprimer une adresse
# -------------------------
@router.delete("/{user_id}/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_address(user_id: UUID, address_id: UUID, db: AsyncSession = Depends(get_db)):
    """Supprime une adresse."""
    service = AddressService(db)
    await service.delete_address(user_id, address_id)


# -------------------------
# Définir adresse par défaut
# -------------------------
@router.patch("/{user_id}/{address_id}/default", response_model=AddressResponse)
async def set_default_address(user_id: UUID, address_id: UUID, db: AsyncSession = Depends(get_db)):
    """Définit une adresse comme adresse par défaut."""
    service = AddressService(db)
    return await service.set_default(user_id, address_id)
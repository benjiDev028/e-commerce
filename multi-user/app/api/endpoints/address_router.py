# app/api/endpoints/address_router.py
import logging
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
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
    try:
        address = await service.create_address(user_id, data)
        return address
    except Exception as e:
        logger.error(f"Erreur création adresse: {e}")
        raise HTTPException(status_code=500, detail="Erreur interne du serveur")


# -------------------------
# Consulter toutes les adresses
# -------------------------
@router.get("/{user_id}", response_model=list[AddressResponse])
async def get_addresses(user_id: UUID, db: AsyncSession = Depends(get_db)):
    """Récupère toutes les adresses d'un utilisateur."""
    service = AddressService(db)
    return await service.get_addresses(user_id)


# -------------------------
# Modifier une adresse
# -------------------------
@router.put("/{user_id}/{address_id}", response_model=AddressResponse)
async def update_address(user_id: UUID, address_id: UUID, data: AddressUpdate, db: AsyncSession = Depends(get_db)):
    """Met à jour une adresse existante."""
    service = AddressService(db)
    try:
        return await service.update_address(user_id, address_id, data)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


# -------------------------
# Supprimer une adresse
# -------------------------
@router.delete("/{user_id}/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_address(user_id: UUID, address_id: UUID, db: AsyncSession = Depends(get_db)):
    """Supprime une adresse."""
    service = AddressService(db)
    try:
        await service.delete_address(user_id, address_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))


# -------------------------
# Définir adresse par défaut
# -------------------------
@router.patch("/{user_id}/{address_id}/default", response_model=AddressResponse)
async def set_default_address(user_id: UUID, address_id: UUID, db: AsyncSession = Depends(get_db)):
    """Définit une adresse comme adresse par défaut."""
    service = AddressService(db)
    try:
        return await service.set_default(user_id, address_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e))
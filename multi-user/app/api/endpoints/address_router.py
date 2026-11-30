# app/api/endpoints/address_router.py
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies.auth import get_current_user
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.schemas.address import AddressCreate, AddressUpdate, AddressResponse
from app.services.address_service import AddressService

router = APIRouter()
logger = get_logger("address_api")


def _check_access(user_id: UUID, current_user: dict) -> None:
    """Vérifie que l'utilisateur accède à ses propres adresses, sauf admin."""
    if current_user["user_id"] != user_id and current_user["role"] != "admin":
        logger.warning(
            f"SECURITY address_access_denied user_id={current_user['user_id']} "
            f"target_user_id={user_id}"
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Vous n'avez pas l'autorisation d'effectuer cette action.")


@router.post("/{user_id}", response_model=AddressResponse, status_code=status.HTTP_201_CREATED)
async def create_address(
    user_id: UUID,
    data: AddressCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    _check_access(user_id, current_user)
    return await AddressService(db).create_address(user_id, data)


@router.get("/{user_id}")
async def get_addresses(
    user_id: UUID,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    _check_access(user_id, current_user)
    return await AddressService(db).get_addresses(user_id, limit=limit, offset=offset)


@router.put("/{user_id}/{address_id}", response_model=AddressResponse)
async def update_address(
    user_id: UUID,
    address_id: UUID,
    data: AddressUpdate,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    _check_access(user_id, current_user)
    return await AddressService(db).update_address(user_id, address_id, data)


@router.delete("/{user_id}/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_address(
    user_id: UUID,
    address_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    _check_access(user_id, current_user)
    await AddressService(db).delete_address(user_id, address_id)


@router.patch("/{user_id}/{address_id}/default", response_model=AddressResponse)
async def set_default_address(
    user_id: UUID,
    address_id: UUID,
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    _check_access(user_id, current_user)
    return await AddressService(db).set_default(user_id, address_id)

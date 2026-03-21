# app/api/v1/user_router.py

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Dict, Any
from uuid import UUID

from app.db.database import get_db
from app.db.schemas.user import UserCreate, UserRead
from app.services.user_service import UserService
from app.core.security import require_roles
from app.core.logging import get_logger

logger = get_logger("user_router")

router = APIRouter(prefix="/users", tags=["users"])


@router.post("/signup", response_model=UserRead)
async def signup(
    user_data: UserCreate,
    db: AsyncSession = Depends(get_db)
):
    """
    Création d’un compte utilisateur.
    """
    logger.info("Signup attempt")

    service = UserService(db)
    user = await service.create_user(user_data)

    logger.info(f"User created id={user.id}")

    return user


@router.get("/me", response_model=UserRead)
async def me(
    payload: Dict[str, Any] = Depends(require_roles("customer", "admin")),
    db: AsyncSession = Depends(get_db)
):
    """
    Récupère le profil utilisateur connecté.
    """

    user_id = UUID(payload["sub"])
    logger.debug(f"Fetching current user id={user_id}")

    service = UserService(db)
    user = await service.get_by_id(user_id)

    if not user:
        logger.warning(f"User not found id={user_id}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    return user


@router.get("/admin/me", response_model=UserRead)
async def admin_me(
    payload: Dict[str, Any] = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db)
):
    """
    Endpoint réservé aux admins.
    """

    user_id = UUID(payload["sub"])
    logger.info(f"Admin access user_id={user_id}")

    service = UserService(db)
    user = await service.get_by_id(user_id)

    return user
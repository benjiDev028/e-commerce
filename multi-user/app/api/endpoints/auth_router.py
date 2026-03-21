# app/api/v1/auth_router.py

from fastapi import APIRouter, Depends
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.auth import RefreshRequest, AuthResponse
from app.db.database import get_db
from app.services.auth_service import AuthService
from app.db.schemas.user import UserRead
from app.core.logging import get_logger

logger = get_logger("auth_router")

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=AuthResponse)
async def login(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    """
    Authentifie un utilisateur.
    Retourne access + refresh token + user
    """

    logger.info(f"Tentative de login pour {form_data.username}")

    service = AuthService(db)
    result = await service.login(form_data.username, form_data.password)

    logger.info(f"Login réussi pour {form_data.username}")

    return {
        "access_token": result["access_token"],
        "refresh_token": result["refresh_token"],
        "token_type": "bearer",
        "user": UserRead.model_validate(result["user"]),
    }


@router.post("/refresh", response_model=AuthResponse)
async def refresh(
    data: RefreshRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Génère un nouveau access token à partir d’un refresh token.
    """

    logger.info("Refresh token request")

    service = AuthService(db)
    result = await service.refresh(data.refresh_token)

    logger.info("Refresh token succès")

    return {
        "access_token": result["access_token"],
        "refresh_token": result["refresh_token"],
        "token_type": "bearer",
        "user": UserRead.model_validate(result["user"]),
    }
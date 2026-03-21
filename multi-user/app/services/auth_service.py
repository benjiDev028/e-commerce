# app/services/auth_service.py

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.user_repository import UserRepository
from app.core.security import (
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
)
from app.core.logging import get_logger

logger = get_logger("auth_service")


class AuthService:
    def __init__(self, db: AsyncSession):
        self.repo = UserRepository(db)

    async def login(self, email: str, password: str):
        user = await self.repo.get_by_email(email)

        # 🔐 Sécurité : ne jamais révéler la cause exacte
        if not user or not verify_password(password, user.password_hash):
            logger.warning("Tentative de login échouée")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid credentials"
            )

        # 🔐 Vérifications métier
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User is inactive"
            )
        """ 
        if not user.email_verified:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Email not verified"
            ) """

        # 🎟️ Tokens
        access = create_access_token({
            "sub": str(user.id),
            "role": user.role
        })

        refresh = create_refresh_token({
            "sub": str(user.id)
        })

        logger.info(f"Login réussi user_id={user.id}")

        return {
            "access_token": access,
            "refresh_token": refresh,
            "user": user
        }

    async def refresh(self, refresh_token: str):
        payload = decode_token(refresh_token, expected_type="refresh")

        user = await self.repo.get_by_id(payload["sub"])

        if not user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User not found"
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User is inactive"
            )

        # 🎟️ Nouveau access + refresh (rotation simple)
        access = create_access_token({
            "sub": str(user.id),
            "role": user.role
        })

        refresh = create_refresh_token({
            "sub": str(user.id)
        })

        logger.info(f"Refresh token utilisé user_id={user.id}")

        return {
            "access_token": access,
            "refresh_token": refresh,
            "user": user
        }
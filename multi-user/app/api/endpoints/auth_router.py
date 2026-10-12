from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rate_limit import limiter

from app.db.schemas.auth import (
    RefreshRequest,
    AuthResponse,
    LogoutRequest,
    EmailVerificationRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    GoogleLoginRequest,
)
from app.db.schemas.user import UserRead

from app.db.database import get_db
from app.services.auth_service import AuthService
from app.services.auth_service import (
    InvalidCredentials,
    TokenError,
    EmailVerificationError,
    PasswordResetError,
    AccountDisabled,
)

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("auth_router")

router = APIRouter(prefix="/auth", tags=["auth"])


# =========================================================
# 🔑 LOGIN
# =========================================================
@router.post("/login", response_model=AuthResponse)
@limiter.limit("10/minute")
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    try:
        logger.info(f"AUTH login_attempt email=***{form_data.username[-4:]}")

        result = await service.login(
            email=form_data.username,
            password=form_data.password
        )

        logger.info("AUTH login_success")

        return {
            "access_token": result["access_token"],
            "refresh_token": result["refresh_token"],
            "token_type": "bearer",
            "user": UserRead.model_validate(result["user"]) if result.get("user") else None
        }

    except InvalidCredentials:
        logger.warning("AUTH invalid_credentials")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou mot de passe incorrect."
        )

    except AccountDisabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Compte désactivé",
        )

    except Exception as e:
        logger.error(f"AUTH login_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )


# =========================================================
# 🟢 LOGIN GOOGLE
# =========================================================
@router.post("/google", response_model=AuthResponse)
@limiter.limit("10/minute")
async def login_google(
    request: Request,
    data: GoogleLoginRequest,
    db: AsyncSession = Depends(get_db),
):
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Connexion Google non configurée",
        )

    service = AuthService(db)
    try:
        return await service.login_with_google(data.id_token)

    except InvalidCredentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connexion Google invalide",
        )

    except AccountDisabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Compte désactivé",
        )

    except Exception as e:
        logger.error(f"AUTH google_login_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )


# =========================================================
# 🔁 REFRESH TOKEN
# =========================================================
@router.post("/refresh", response_model=AuthResponse)
async def refresh(
    data: RefreshRequest,
    db: AsyncSession = Depends(get_db)
):
    service = AuthService(db)

    try:
        logger.info("AUTH refresh_attempt")

        result = await service.refresh(data.refresh_token)

        logger.info("AUTH refresh_success")

        return {
            "access_token": result["access_token"],
            "refresh_token": result["refresh_token"],
            "token_type": "bearer",
            "user": UserRead.model_validate(result["user"]) if result.get("user") else None
        }

    except TokenError:
        logger.warning("AUTH refresh_invalid_token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre session a expiré. Reconnectez-vous."
        )

    except Exception as e:
        logger.error(f"AUTH refresh_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )


# =========================================================
# 🚪 LOGOUT
# =========================================================
@router.post("/logout")
async def logout(
    request: Request,
    data: LogoutRequest,
    db: AsyncSession = Depends(get_db)
):
    service = AuthService(db)

    try:
        logger.info("AUTH logout_attempt")

        # Récupère le JTI de l'access token courant (posé par le middleware)
        user_ctx = getattr(request.state, "user", None)
        access_jti = user_ctx.get("jti") if user_ctx else None
        access_ttl = settings.ACCESS_TOKEN_TTL * 60  # minutes → secondes

        result = await service.logout(data.refresh_token, access_jti, access_ttl)

        logger.info("AUTH logout_success")

        return result

    except Exception as e:
        logger.error(f"AUTH logout_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )


# =========================================================
# 📧 SEND VERIFICATION CODE
# =========================================================
@router.post("/send-verification")
@limiter.limit("5/minute")
async def send_verification(
    request: Request,
    data: EmailVerificationRequest,
    db: AsyncSession = Depends(get_db)
):
    service = AuthService(db)

    try:
        logger.info(f"AUTH send_verification email=***{data.email[-4:]}")

        result = await service.send_email_verification(data.email)

        return result

    except EmailVerificationError as e:
        logger.warning(f"AUTH verification_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    except Exception as e:
        logger.error(f"AUTH send_verification_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )


# =========================================================
# 📧 VERIFY EMAIL
# =========================================================
@router.post("/verify-email")
@limiter.limit("10/minute")
async def verify_email(
    request: Request,
    data: EmailVerificationRequest,
    db: AsyncSession = Depends(get_db)
):
    service = AuthService(db)

    try:
        logger.info(f"AUTH verify_email email=***{data.email[-4:]}")

        result = await service.verify_email(
            email=data.email,
            code=data.code
        )

        logger.info("AUTH email_verified")

        return result

    except EmailVerificationError as e:
        logger.warning(f"AUTH verify_failed {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    except Exception as e:
        logger.error(f"AUTH verify_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )


# =========================================================
# 🔑 FORGOT PASSWORD
# =========================================================
@router.post("/forgot-password")
@limiter.limit("5/minute")
async def forgot_password(
    request: Request,
    data: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    try:
        logger.info(f"AUTH forgot_password_attempt email=***{data.email[-4:]}")
        result = await service.send_password_reset(data.email)
        return result

    except PasswordResetError as e:
        logger.warning(f"AUTH forgot_password_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    except Exception as e:
        logger.error(f"AUTH forgot_password_unexpected {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )


# =========================================================
# 🔑 RESET PASSWORD
# =========================================================
@router.post("/reset-password")
@limiter.limit("5/minute")
async def reset_password(
    request: Request,
    data: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    service = AuthService(db)

    try:
        logger.info(f"AUTH reset_password_attempt email=***{data.email[-4:]}")
        result = await service.reset_password(
            email=data.email,
            code=data.code,
            new_password=data.new_password,
        )
        return result

    except PasswordResetError as e:
        logger.warning(f"AUTH reset_password_failed {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    except Exception as e:
        logger.error(f"AUTH reset_password_unexpected {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Une erreur est survenue de notre côté. Réessayez dans un instant."
        )
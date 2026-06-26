from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.schemas.auth import (
    RefreshRequest,
    AuthResponse,
    LogoutRequest,
    EmailVerificationRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
)
from app.db.schemas.user import UserRead

from app.db.database import get_db
from app.services.auth_service import AuthService
from app.services.auth_service import (
    InvalidCredentials,
    TokenError,
    EmailVerificationError,
    PasswordResetError,
)

from app.core.logging import get_logger

logger = get_logger("auth_router")

router = APIRouter(prefix="/auth", tags=["auth"])


# =========================================================
# 🔑 LOGIN
# =========================================================
@router.post("/login", response_model=AuthResponse)
async def login(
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
            detail="Invalid credentials"
        )

    except Exception as e:
        logger.error(f"AUTH login_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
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
            detail="Invalid or expired refresh token"
        )

    except Exception as e:
        logger.error(f"AUTH refresh_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )


# =========================================================
# 🚪 LOGOUT
# =========================================================
@router.post("/logout")
async def logout(
    data: LogoutRequest,
    db: AsyncSession = Depends(get_db)
):
    service = AuthService(db)

    try:
        logger.info("AUTH logout_attempt")

        result = await service.logout(data.refresh_token)

        logger.info("AUTH logout_success")

        return result

    except Exception as e:
        logger.error(f"AUTH logout_error {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Internal server error"
        )


# =========================================================
# 📧 SEND VERIFICATION CODE
# =========================================================
@router.post("/send-verification")
async def send_verification(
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
            detail="Internal server error"
        )


# =========================================================
# 📧 VERIFY EMAIL
# =========================================================
@router.post("/verify-email")
async def verify_email(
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
            detail="Internal server error"
        )


# =========================================================
# 🔑 FORGOT PASSWORD
# =========================================================
@router.post("/forgot-password")
async def forgot_password(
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
            detail="Internal server error"
        )


# =========================================================
# 🔑 RESET PASSWORD
# =========================================================
@router.post("/reset-password")
async def reset_password(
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
            detail="Internal server error"
        )
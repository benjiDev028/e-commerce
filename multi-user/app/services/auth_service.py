import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from app.core.logging import get_logger
from app.core.security import verify_password, create_access_token
from app.core.config import settings
from app.core.notification_client import NotificationClient, notification_event_id

from app.db.models.refresh_token import RefreshToken
from app.db.models.email_verification import EmailVerification

from app.repositories.user_repository import UserRepository
from app.repositories.refresh_token_repository import RefreshTokenRepository
from app.repositories.email_verification_repository import EmailVerificationRepository


# =========================================================
# 🔥 CUSTOM EXCEPTIONS (clean API errors)
# =========================================================

class AuthError(Exception):
    pass


class InvalidCredentials(AuthError):
    pass


class TokenError(AuthError):
    pass


class EmailVerificationError(AuthError):
    pass


# =========================================================
# 🔐 AUTH SERVICE
# =========================================================

logger = get_logger("auth_service")


class AuthService:

    def __init__(self, db):
        self.db = db

        self.users = UserRepository(db)
        self.tokens = RefreshTokenRepository(db)
        self.verifications = EmailVerificationRepository(db)
        self.notifications = NotificationClient()

    # =========================================================
    # 🔑 LOGIN
    # =========================================================
    async def login(self, email: str, password: str):

        logger.info(f"Login attempt email={self._mask(email)}")

        user = await self.users.get_by_email(email)

        if not user:
            logger.warning(f"SECURITY login_failed_user_not_found email={self._mask(email)}")
            raise InvalidCredentials("Invalid credentials")

        if not verify_password(password, user.password_hash):
            logger.warning(f"SECURITY login_failed_wrong_password user_id={user.id}")
            raise InvalidCredentials("Invalid credentials")

        # 🔐 JWT enrichi
        access_token = create_access_token({
            "sub": str(user.id),
            "role": user.role,
            "email": user.email
        })

        # 🔁 refresh token sécurisé
        refresh_raw = secrets.token_urlsafe(64)
        refresh_hash = self._hash(refresh_raw)

        token = RefreshToken(
            user_id=user.id,
            token_hash=refresh_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(
                minutes=settings.REFRESH_TOKEN_TTL
            ),
        )

        await self.tokens.create(token)

        logger.info(f"AUDIT login_success user_id={user.id}")

        return {
            "access_token": access_token,
            "refresh_token": refresh_raw,
            "token_type": "bearer"
        }

    # =========================================================
    # 🔁 REFRESH TOKEN (ROTATION)
    # =========================================================
    async def refresh(self, refresh_token: str):

        logger.info("Refresh token attempt")

        token_hash = self._hash(refresh_token)
        token = await self.tokens.get_by_hash(token_hash)

        if not token:
            logger.warning("SECURITY invalid_refresh_token")
            raise TokenError("Invalid refresh token")

        if token.is_revoked:
            logger.warning(f"SECURITY revoked_refresh_token user_id={token.user_id}")
            raise TokenError("Token revoked")

        if token.expires_at < datetime.now(timezone.utc):
            logger.warning(f"SECURITY expired_refresh_token user_id={token.user_id}")
            raise TokenError("Token expired")

        # 🔥 rotation (invalidate old token)
        await self.tokens.revoke(token)

        # 🔐 nouveau access token
        access_token = create_access_token({
            "sub": str(token.user_id)
        })

        # 🔁 nouveau refresh token
        new_refresh_raw = secrets.token_urlsafe(64)
        new_refresh_hash = self._hash(new_refresh_raw)

        new_token = RefreshToken(
            user_id=token.user_id,
            token_hash=new_refresh_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(
                minutes=settings.REFRESH_TOKEN_TTL
            ),
        )

        await self.tokens.create(new_token)

        logger.info(f"AUDIT refresh_success user_id={token.user_id}")

        return {
            "access_token": access_token,
            "refresh_token": new_refresh_raw,
            "token_type": "bearer"
        }

    # =========================================================
    # 🚪 LOGOUT
    # =========================================================
    async def logout(self, refresh_token: str):

        logger.info("Logout attempt")

        token_hash = self._hash(refresh_token)
        token = await self.tokens.get_by_hash(token_hash)

        if token:
            await self.tokens.revoke(token)
            logger.info(f"AUDIT logout_success user_id={token.user_id}")

        # ⚠️ toujours retourner succès (sécurité)
        return {"message": "logged out"}

    # =========================================================
    # 📧 GENERATE EMAIL CODE
    # =========================================================
    async def send_email_verification(self, email: str):

        logger.info(f"Generate email verification email={self._mask(email)}")

        user = await self.users.get_by_email(email)

        if not user:
            logger.warning("SECURITY email_verification_user_not_found")
            raise EmailVerificationError("User not found")

        code = self._generate_code()

        verification = EmailVerification(
            user_id=user.id,
            email=email,
            code=code,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        )

        created_verification = await self.verifications.create(verification)

        try:
            await self.notifications.send_verification_code(
                user=user,
                code=code,
                verification_id=created_verification.id,
            )
        except Exception as exc:
            logger.error(f"verification_notification_failed user_id={user.id} error={exc}")
            raise EmailVerificationError("Verification notification could not be sent") from exc

        logger.info(f"AUDIT verification_code_sent user_id={user.id}")

        return {"message": "verification code sent"}

    # =========================================================
    # 📧 VERIFY EMAIL
    # =========================================================
    async def verify_email(self, email: str, code: str):

        logger.info(f"Verify email attempt email={self._mask(email)}")

        verification = await self.verifications.get(email, code)

        if not verification:
            logger.warning("SECURITY invalid_verification_code")
            raise EmailVerificationError("Invalid code")

        if verification.is_used:
            logger.warning("SECURITY verification_code_already_used")
            raise EmailVerificationError("Code already used")

        if verification.expires_at < datetime.now(timezone.utc):
            logger.warning("SECURITY verification_code_expired")
            raise EmailVerificationError("Code expired")

        user = await self.users.get_by_id(verification.user_id)

        if not user:
            logger.error("User not found for verification")
            raise EmailVerificationError("User not found")

        # 🔐 transaction cohérente
        user.email_verified = True
        await self.verifications.mark_used(verification)

        await self.db.commit()

        logger.info(f"AUDIT email_verified user_id={user.id}")

        await self.notifications.send_email(
            event_id=notification_event_id("user-email-verified", user.id),
            event_type="user.email_verified",
            user=user,
            template_key="user_email_verified",
            variables={},
        )

        return {"message": "email verified"}

    # =========================================================
    # 🔧 HELPERS
    # =========================================================
    def _hash(self, value: str) -> str:
        return hashlib.sha256(value.encode()).hexdigest()

    def _generate_code(self) -> str:
        # 🔐 sécurisé (pas random classique)
        return str(secrets.randbelow(900000) + 100000)

    def _mask(self, email: str) -> str:
        return f"***{email[-4:]}" if len(email) > 4 else "***"

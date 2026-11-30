import asyncio
import hashlib
import secrets
import string
import time
from datetime import datetime, timedelta, timezone

from app.core.logging import get_logger
from app.core.security import verify_password_async, create_access_token, hash_password_async
from app.core.config import settings
from app.core.notification_client import NotificationClient, notification_event_id

from app.db.models.refresh_token import RefreshToken
from app.db.models.email_verification import EmailVerification
from app.db.models.password_reset import PasswordReset
from app.db.models.user import User, UserRole

from app.repositories.user_repository import UserRepository
from app.repositories.refresh_token_repository import RefreshTokenRepository
from app.repositories.email_verification_repository import EmailVerificationRepository
from app.repositories.password_reset_repository import PasswordResetRepository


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


class EmailChangeError(AuthError):
    pass


class PasswordResetError(AuthError):
    pass


class AccountDisabled(AuthError):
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
        self.resets = PasswordResetRepository(db)
        self.notifications = NotificationClient()

    # =========================================================
    # 🔑 LOGIN
    # =========================================================
    async def login(self, email: str, password: str):

        email = email.strip().lower()

        logger.info(f"Login attempt email={self._mask(email)}")

        user = await self.users.get_by_email(email)

        if not user:
            logger.warning(f"SECURITY login_failed_user_not_found email={self._mask(email)}")
            raise InvalidCredentials("Invalid credentials")

        if not await verify_password_async(password, user.password_hash):
            logger.warning(f"SECURITY login_failed_wrong_password user_id={user.id}")
            raise InvalidCredentials("Invalid credentials")

        # Après le mot de passe : un compte désactivé ne se révèle qu'au vrai titulaire
        if not user.is_active:
            logger.warning(f"SECURITY login_inactive user_id={user.id}")
            raise AccountDisabled("Compte désactivé")

        logger.info(f"AUDIT login_success user_id={user.id}")

        return await self._issue_tokens(user)

    # =========================================================
    # 🎟 ÉMISSION DES TOKENS 
    # =========================================================
    async def _issue_tokens(self, user) -> dict:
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
            expires_at=datetime.now(timezone.utc) + timedelta(seconds=settings.REFRESH_TOKEN_TTL),
        )

        await self.tokens.create(token)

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

        # Rôle relu en base : un changement (ex. promotion owner à l'approbation
        # d'une boutique) est pris en compte au prochain refresh. Un compte
        # désactivé ou supprimé ne peut plus rafraîchir.
        user = await self.users.get_by_id(token.user_id)
        if not user or not user.is_active:
            logger.warning(f"SECURITY refresh_inactive_user user_id={token.user_id}")
            raise TokenError("User inactive")

        # 🔐 nouveau access token
        access_token = create_access_token({
            "sub": str(user.id),
            "role": user.role,
            "email": user.email,
        })

        # 🔁 nouveau refresh token
        new_refresh_raw = secrets.token_urlsafe(64)
        new_refresh_hash = self._hash(new_refresh_raw)

        new_token = RefreshToken(
            user_id=token.user_id,
            token_hash=new_refresh_hash,
            expires_at=datetime.now(timezone.utc) + timedelta(seconds=settings.REFRESH_TOKEN_TTL),
        )

        await self.tokens.create(new_token)

        logger.info(f"AUDIT refresh_success user_id={token.user_id}")

        return {
            "access_token": access_token,
            "refresh_token": new_refresh_raw,
            "token_type": "bearer",
            "user": user,
        }

    # =========================================================
    # 🚪 LOGOUT
    # =========================================================
    async def logout(self, refresh_token: str, access_jti: str | None = None, access_ttl_seconds: int = 0):

        logger.info("Logout attempt")

        token_hash = self._hash(refresh_token)
        token = await self.tokens.get_by_hash(token_hash)

        if token:
            await self.tokens.revoke(token)
            logger.info(f"AUDIT logout_success user_id={token.user_id}")

        # 🔐 blackliste l'access token pour le reste de sa durée de vie
        if access_jti and access_ttl_seconds > 0:
            from app.core.redis_client import blacklist_token
            await blacklist_token(access_jti, access_ttl_seconds)

        # ⚠️ toujours retourner succès (sécurité)
        return {"message": "logged out"}

    # =========================================================
    # 📧 GENERATE EMAIL CODE
    # =========================================================
    async def send_email_verification(self, email: str):

        logger.info(f"Generate email verification email={self._mask(email)}")
        t0 = time.monotonic()

        try:
            user = await self.users.get_by_email(email)

            if not user:
                # Anti-enumeration : même réponse qu'un compte existant
                logger.warning(f"SECURITY email_verification_user_not_found email={self._mask(email)}")
                return {"message": "verification code sent"}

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
                raise EmailVerificationError("L'envoi du code a échoué. Réessayez dans un instant.") from exc

            logger.info(f"AUDIT verification_code_sent user_id={user.id}")

            return {"message": "verification code sent"}
        finally:
            await self._constant_time_delay(t0)

    # =========================================================
    # 📧 VERIFY EMAIL
    # =========================================================
    async def verify_email(self, email: str, code: str):

        logger.info(f"Verify email attempt email={self._mask(email)}")

        verification = await self.verifications.get(email, code)

        if not verification:
            logger.warning("SECURITY invalid_verification_code")
            raise EmailVerificationError("Code incorrect. Vérifiez le code reçu par e-mail.")

        if verification.is_used:
            logger.warning("SECURITY verification_code_already_used")
            raise EmailVerificationError("Ce code a déjà été utilisé. Demandez-en un nouveau.")

        if verification.expires_at < datetime.now(timezone.utc):
            logger.warning("SECURITY verification_code_expired")
            raise EmailVerificationError("Ce code a expiré. Demandez-en un nouveau.")

        user = await self.users.get_by_id(verification.user_id)

        if not user:
            logger.error("User not found for verification")
            raise EmailVerificationError("Compte introuvable.")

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
    # 📧 CHANGE EMAIL — étape 1 : code envoyé à la NOUVELLE adresse
    # =========================================================
    async def request_email_change(self, user_id, new_email: str):

        logger.info(f"Email change requested user_id={user_id}")

        user = await self.users.get_by_id(user_id)
        if not user:
            raise EmailChangeError("Compte introuvable.")

        if new_email == user.email:
            raise EmailChangeError("C'est déjà votre adresse e-mail actuelle.")

        existing = await self.users.get_by_email(new_email)
        if existing:
            raise EmailChangeError("Cette adresse e-mail est déjà utilisée par un autre compte.")

        # Invalide toute demande précédente non utilisée (sinon un ancien code,
        # ex. ré-envoyé après une faute de frappe, resterait utilisable et
        # appliquerait la mauvaise adresse).
        await self.verifications.invalidate_pending_email_changes(user.id, user.email)

        code = self._generate_code()

        verification = EmailVerification(
            user_id=user.id,
            email=new_email,
            code=code,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        )

        created_verification = await self.verifications.create(verification)

        try:
            await self.notifications.send_email_change_code(
                user=user,
                new_email=new_email,
                code=code,
                verification_id=created_verification.id,
            )
        except Exception as exc:
            logger.error(f"email_change_notification_failed user_id={user.id} error={exc}")
            raise EmailChangeError("L'envoi du code a échoué. Réessayez dans un instant.") from exc

        logger.info(f"AUDIT email_change_code_sent user_id={user.id}")

        return {"message": "verification code sent"}

    # =========================================================
    # 📧 CHANGE EMAIL — étape 2 : confirmation du code
    # =========================================================
    async def confirm_email_change(self, user_id, code: str):

        logger.info(f"Email change confirmation attempt user_id={user_id}")

        verification = await self.verifications.get_by_user_and_code(user_id, code)

        if not verification:
            logger.warning(f"SECURITY invalid_email_change_code user_id={user_id}")
            raise EmailChangeError("Code incorrect. Vérifiez le code reçu par e-mail.")

        if verification.is_used:
            raise EmailChangeError("Ce code a déjà été utilisé. Demandez-en un nouveau.")

        if verification.expires_at < datetime.now(timezone.utc):
            raise EmailChangeError("Ce code a expiré. Demandez-en un nouveau.")

        user = await self.users.get_by_id(user_id)
        if not user:
            raise EmailChangeError("Compte introuvable.")

        new_email = verification.email

        # Revalidation à la confirmation : l'adresse a pu être prise entre les deux étapes.
        existing = await self.users.get_by_email(new_email)
        if existing and existing.id != user.id:
            raise EmailChangeError("Cette adresse e-mail est désormais utilisée par un autre compte.")

        old_email = user.email
        user.email = new_email
        # On vient de prouver la possession de la nouvelle adresse via le code.
        user.email_verified = True
        await self.verifications.mark_used(verification)
        updated = await self.users.update(user)

        logger.info(f"AUDIT email_changed user_id={user.id}")

        try:
            await self.notifications.send_email_changed_alert(
                user=updated,
                old_email=old_email,
                new_email=new_email,
            )
        except Exception as exc:
            # Best-effort : l'email a déjà été changé, l'alerte de sécurité ne doit pas faire échouer la requête.
            logger.error(f"email_changed_alert_failed user_id={user.id} error={exc}")

        return updated

    # =========================================================
    # 🔑 FORGOT PASSWORD — envoie un code de réinitialisation
    # =========================================================
    async def send_password_reset(self, email: str):

        logger.info(f"Password reset request email={self._mask(email)}")
        t0 = time.monotonic()

        try:
            user = await self.users.get_by_email(email)

            # Anti-enumeration : même réponse qu'un compte existant
            if not user:
                logger.warning(f"SECURITY password_reset_user_not_found email={self._mask(email)}")
                return {"message": "Si ce compte existe, vous recevrez un code par email."}

            code = self._generate_code()
            code_hash = self._hash(code)

            reset = PasswordReset(
                user_id=user.id,
                code_hash=code_hash,
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=15),
            )

            created_reset = await self.resets.create(reset)

            try:
                await self.notifications.send_password_reset(
                    user=user,
                    code=code,
                    reset_id=created_reset.id,
                )
            except Exception as exc:
                logger.error(f"password_reset_notification_failed user_id={user.id} error={exc}")
                raise PasswordResetError("L'envoi du code a échoué. Réessayez dans un instant.") from exc

            logger.info(f"AUDIT password_reset_code_sent user_id={user.id}")
            return {"message": "Si ce compte existe, vous recevrez un code par email."}
        finally:
            await self._constant_time_delay(t0)

    # =========================================================
    # 🔑 RESET PASSWORD — valide le code et change le mot de passe
    # =========================================================
    async def reset_password(self, email: str, code: str, new_password: str):

        logger.info(f"Password reset attempt email={self._mask(email)}")

        user = await self.users.get_by_email(email)

        # Anti-enumeration : même erreur générique
        if not user:
            logger.warning(f"SECURITY reset_password_user_not_found email={self._mask(email)}")
            raise PasswordResetError("Code invalide ou expiré")

        code_hash = self._hash(code)
        reset = await self.resets.get_valid(user.id, code_hash)

        if not reset:
            logger.warning(f"SECURITY reset_password_invalid_code user_id={user.id}")
            raise PasswordResetError("Code invalide ou expiré")

        # Mise à jour du mot de passe
        user.password_hash = await hash_password_async(new_password)
        await self.resets.mark_used(reset)
        await self.db.commit()

        # Mot de passe réinitialisé : toutes les sessions existantes sont fermées
        from app.core.redis_client import revoke_user_access_tokens
        await self.tokens.revoke_all_for_user(user.id)
        await revoke_user_access_tokens(user.id)

        logger.info(f"AUDIT password_reset_success user_id={user.id}")
        return {"message": "Mot de passe réinitialisé"}

    # =========================================================
    # 🔧 HELPERS
    # =========================================================
    def _hash(self, value: str) -> str:
        return hashlib.sha256(value.encode()).hexdigest()

    async def _constant_time_delay(self, t0: float, min_ms: float = 500.0) -> None:
        """Garantit un temps de réponse minimum pour contrer les timing attacks."""
        elapsed_ms = (time.monotonic() - t0) * 1000
        delay = max(0.0, (min_ms - elapsed_ms) / 1000)
        if delay > 0:
            await asyncio.sleep(delay)

    def _generate_code(self) -> str:
        # 🔐 8 chars alphanumériques = 2.8 trillion combinaisons
        alphabet = string.ascii_uppercase + string.digits
        return "".join(secrets.choice(alphabet) for _ in range(8))

    def _mask(self, email: str) -> str:
        return f"***{email[-4:]}" if len(email) > 4 else "***"

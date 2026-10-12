import asyncio
import hashlib
import secrets
import string
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy.exc import IntegrityError

from app.core.logging import get_logger
from app.core.security import verify_password_async, create_access_token, hash_password_async
from app.core.config import settings
from app.core.notification_client import NotificationClient, notification_event_id
from app.core.identity import title_name
from app.core.google_auth import GoogleTokenError, verify_google_id_token

from app.db.models.refresh_token import RefreshToken
from app.db.models.email_verification import EmailVerification
from app.db.models.password_reset import PasswordReset
from app.db.models.user import User, UserRole
from app.db.models.user_identity import UserIdentity

from app.repositories.user_repository import UserRepository
from app.repositories.refresh_token_repository import RefreshTokenRepository
from app.repositories.email_verification_repository import EmailVerificationRepository
from app.repositories.password_reset_repository import PasswordResetRepository
from app.repositories.user_identity_repository import UserIdentityRepository

GOOGLE_PROVIDER = "google"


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
        self.identities = UserIdentityRepository(db)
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
    # 🎟 ÉMISSION DES TOKENS (login mot de passe & Google)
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
            expires_at=datetime.now(timezone.utc) + timedelta(
                minutes=settings.REFRESH_TOKEN_TTL
            ),
        )

        await self.tokens.create(token)

        return {
            "access_token": access_token,
            "refresh_token": refresh_raw,
            "token_type": "bearer"
        }

    # =========================================================
    # 🟢 LOGIN GOOGLE (ID token Google Identity Services)
    # =========================================================
    async def login_with_google(self, id_token: str) -> dict:
        try:
            claims = await verify_google_id_token(id_token)
        except GoogleTokenError as e:
            logger.warning(f"SECURITY google_token_invalid reason={e}")
            raise InvalidCredentials("Invalid Google token") from e

        # Sans email vérifié par Google, impossible de rattacher un compte sûrement.
        if claims.get("email_verified") is not True:
            logger.warning("SECURITY google_email_not_verified")
            raise InvalidCredentials("Google email not verified")

        sub = str(claims["sub"])
        email = str(claims["email"]).strip().lower()

        identity = await self.identities.get_by_provider(GOOGLE_PROVIDER, sub)
        if identity:
            user = await self.users.get_by_id(identity.user_id)
        else:
            try:
                user = await self.users.get_by_email(email)
                if user:
                    await self._link_google_to_existing(user, sub, email)
                else:
                    user = await self._create_google_user(claims, sub, email)
            except IntegrityError:
                # Requête concurrente (double clic) : l'autre a déjà lié le compte.
                identity = await self.identities.get_by_provider(GOOGLE_PROVIDER, sub)
                if not identity:
                    raise
                user = await self.users.get_by_id(identity.user_id)

        if not user or not user.is_active:
            logger.warning(f"SECURITY google_login_inactive user_id={getattr(user, 'id', None)}")
            raise AccountDisabled("Compte désactivé")

        logger.info(f"AUDIT google_login_success user_id={user.id}")
        return await self._issue_tokens(user)

    async def _link_google_to_existing(self, user, sub: str, email: str) -> None:
        # Pré-détournement de compte : quelqu'un a pu s'inscrire avec cet email
        # sans le prouver. Google prouve que la personne en face possède l'email :
        # on retire le mot de passe non vérifié et on coupe ses sessions.
        if not user.email_verified:
            logger.warning(f"SECURITY google_link_unverified_account_reset user_id={user.id}")
            user.password_hash = None
            await self.tokens.revoke_all_for_user(user.id)
        user.email_verified = True
        await self.users.update(user)
        await self.identities.link(
            UserIdentity(user_id=user.id, provider=GOOGLE_PROVIDER, provider_user_id=sub, email=email)
        )
        logger.info(f"AUDIT google_identity_linked user_id={user.id}")

    async def _create_google_user(self, claims: dict, sub: str, email: str):
        user = User(
            email=email,
            password_hash=None,
            role=UserRole.customer,  # jamais owner/admin via un fournisseur externe
            is_active=True,
            email_verified=True,
            first_name=(title_name(claims.get("given_name")) or "")[:50] or None,
            last_name=(title_name(claims.get("family_name")) or "")[:50] or None,
        )
        await self.identities.link(
            UserIdentity(provider=GOOGLE_PROVIDER, provider_user_id=sub, email=email),
            user=user,
        )
        logger.info(f"AUDIT google_signup user_id={user.id}")
        return user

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
            expires_at=datetime.now(timezone.utc) + timedelta(
                minutes=settings.REFRESH_TOKEN_TTL
            ),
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

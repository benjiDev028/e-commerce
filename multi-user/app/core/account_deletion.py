"""Suppression d'un compte = anonymisation (le compte reste pour l'historique)."""
from datetime import datetime, timezone

import httpx
from fastapi import HTTPException, status
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.core.security import create_access_token
from app.db.models.address import UserAddress
from app.db.models.email_verification import EmailVerification
from app.db.models.marketing_email_log import MarketingEmailLog
from app.db.models.password_reset import PasswordReset
from app.db.models.refresh_token import RefreshToken
from app.db.models.user import User, UserRole
from app.db.models.user_identity import UserIdentity
from app.db.models.wishlist import WishlistItem

logger = get_logger("account_deletion")

# Domaine des comptes supprimés : aucun e-mail n'y est jamais envoyé
DELETED_EMAIL_DOMAIN = "deleted.zariha.com"
PERSONAL_TABLES = (UserAddress, WishlistItem, UserIdentity, PasswordReset, EmailVerification,
                   RefreshToken, MarketingEmailLog)


def deleted_email(user_id) -> str:
    return f"supprime-{str(user_id).replace('-', '')[:16]}@{DELETED_EMAIL_DOMAIN}"


async def ensure_no_open_shop(user_id) -> None:
    """409 si le compte a une boutique encore ouverte ; 503 si on ne peut pas le savoir."""
    token = create_access_token({"sub": "00000000-0000-0000-0000-000000000000", "role": "admin",
                                 "email": "user-service@multi.local"})
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{settings.TENANT_SERVICE_URL.rstrip('/')}/v1/admin/tenants/{user_id}/shop-status",
                headers={"Authorization": f"Bearer {token}"},
            )
    except Exception as exc:  # noqa: BLE001
        logger.error(f"closure-check injoignable user_id={user_id} error={exc}")
        resp = None
    if resp is not None and resp.status_code == 404:
        return  # aucune boutique
    if resp is None or resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Impossible de vérifier la boutique de ce compte, réessayez.",
        )
    if resp.json().get("status") != "deleted":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ce compte a une boutique ouverte : fermez-la d'abord (Admin → Boutiques).",
        )


async def anonymize(db: AsyncSession, user: User) -> None:
    for model in PERSONAL_TABLES:
        await db.execute(delete(model).where(model.user_id == user.id))
    user.email = deleted_email(user.id)
    user.first_name = None
    user.last_name = None
    user.phone_number = None
    user.password_hash = None
    user.is_active = False
    user.email_verified = False
    user.marketing_emails = False
    if user.role == UserRole.owner:
        user.role = UserRole.customer
    user.deleted_at = datetime.now(timezone.utc)
    await db.commit()

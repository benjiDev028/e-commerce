from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from jose import jwt
from pydantic import BaseModel, ConfigDict, EmailStr

from app.core.config import settings
from app.core.logging import get_logger


logger = get_logger("user_client")


class UserContact(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    email: EmailStr
    first_name: str | None = None
    last_name: str | None = None
    role: str | None = None
    email_verified: bool = False
    is_active: bool = True


class UserClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.USER_URL).rstrip("/")

    async def get_user_contact(self, user_id: UUID | str) -> UserContact | None:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(
                    f"{self.base_url}/admin/users/{user_id}",
                    headers={"Authorization": f"Bearer {_create_admin_token()}"},
                )
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return UserContact.model_validate(response.json())
        except Exception as exc:
            logger.warning("user contact lookup failed user_id=%s error=%s", user_id, exc)
            return None


    async def promote_to_owner(self, user_id: UUID | str) -> None:
        """Donne le rôle owner (approbation d'une boutique). Lève en cas d'échec.

        "déjà owner" est accepté : comptes promus par l'ancien parcours.
        """
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.patch(
                f"{self.base_url}/admin/users/{user_id}",
                headers={"Authorization": f"Bearer {_create_admin_token()}"},
            )
        if response.status_code == 400 and "déjà owner" in str(_detail(response)):
            return
        response.raise_for_status()


def _create_admin_token() -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "00000000-0000-0000-0000-000000000000",
        "role": "admin",
        "email": "tenant-service@multi.local",
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
        "iss": settings.USER_SERVICE_JWT_ISSUER,
        "aud": settings.USER_SERVICE_JWT_AUDIENCE,
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.ALGORITHM)


def _detail(response: httpx.Response):
    try:
        return response.json().get("detail")
    except Exception:  # noqa: BLE001
        return response.text

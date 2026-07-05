from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from jose import jwt
from pydantic import BaseModel, ConfigDict, EmailStr

from app.core.config import settings
from app.core.logging import logger


class UserContact(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    email: EmailStr
    first_name: str | None = None
    last_name: str | None = None
    phone_number: str | None = None


class UserClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.user_url).rstrip("/")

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


def _create_admin_token() -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "00000000-0000-0000-0000-000000000000",
        "role": "admin",
        "email": "order-service@multi.local",
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
        "iss": settings.user_service_jwt_issuer,
        "aud": settings.user_service_jwt_audience,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)

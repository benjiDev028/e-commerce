import httpx
from pydantic import BaseModel, ConfigDict

from app.core.config import settings
from app.core.logging import logger


class TenantNotificationContact(BaseModel):
    model_config = ConfigDict(extra="ignore")

    tenant_id: int
    tenant_name: str
    owner_user_id: str
    status: str


class TenantClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.tenant_url).rstrip("/")

    async def get_notification_contact(self, tenant_id: int) -> TenantNotificationContact | None:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(f"{self.base_url}/tenants/{tenant_id}/notification-contact")
            if response.status_code == 404:
                return None
            response.raise_for_status()
            return TenantNotificationContact.model_validate(response.json())
        except Exception as exc:
            logger.warning("tenant contact lookup failed tenant_id=%s error=%s", tenant_id, exc)
            return None

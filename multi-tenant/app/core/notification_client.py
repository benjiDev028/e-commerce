import httpx

from app.core.config import settings
from app.core.logging import get_logger
from app.db.models.tenant import Tenant


logger = get_logger("notification_client")


class NotificationClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.NOTIFICATION_URL).rstrip("/")
        self.enabled = settings.NOTIFICATION_ENABLED
        self.timeout = settings.NOTIFICATION_TIMEOUT_SECONDS

    async def send_tenant_created(self, *, tenant: Tenant, owner_email: str | None) -> None:
        if not owner_email:
            logger.info("Skipping tenant notification without owner email tenant_id=%s", tenant.id)
            return

        await self._send(
            {
                "event_id": f"tenant-created-{tenant.id}",
                "event_type": "tenant.created",
                "template_key": "tenant_created",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": {
                    "tenant_id": tenant.id,
                    "tenant_name": tenant.name,
                    "status": tenant.status.value if hasattr(tenant.status, "value") else str(tenant.status),
                },
                "metadata": {
                    "source": settings.PROJECT_NAME,
                    "tenant_id": tenant.id,
                    "user_id": str(tenant.user_id),
                },
            }
        )

    async def _send(self, payload: dict) -> None:
        if not self.enabled:
            return

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(f"{self.base_url}/notifications", json=payload)
            response.raise_for_status()
        except Exception as exc:
            logger.error("notification enqueue failed event_type=%s error=%s", payload.get("event_type"), exc)

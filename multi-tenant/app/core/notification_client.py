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

    async def send_tenant_status_changed(
        self,
        *,
        tenant: Tenant,
        owner_email: str | None,
        owner_name: str | None,
        previous_status: str | None,
    ) -> None:
        if not owner_email:
            logger.info("Skipping tenant status notification without owner email tenant_id=%s", tenant.id)
            return

        status_value = tenant.status.value if hasattr(tenant.status, "value") else str(tenant.status)
        await self._send(
            {
                "event_id": f"tenant-status-{tenant.id}-{status_value}",
                "event_type": "tenant.status_changed",
                "template_key": "tenant_status_changed",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": {
                    "owner_name": owner_name or "vendeur",
                    "tenant_id": tenant.id,
                    "tenant_name": tenant.name,
                    "status": status_value,
                    "status_label": _tenant_status_label(status_value),
                    "previous_status": previous_status or "",
                    "is_active": status_value == "active",
                    "is_suspended": status_value == "suspended",
                    "is_deleted": status_value == "deleted",
                },
                "metadata": {
                    "source": settings.PROJECT_NAME,
                    "tenant_id": tenant.id,
                    "user_id": str(tenant.user_id),
                    "previous_status": previous_status,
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


def _tenant_status_label(status: str) -> str:
    return {
        "active": "activee",
        "pending": "en attente",
        "suspended": "suspendue",
        "deleted": "supprimee",
    }.get(status, status)

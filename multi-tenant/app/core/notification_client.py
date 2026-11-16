import httpx

from app.core.config import settings
from app.core.logging import get_logger
from app.db.models.tenant import Tenant
from app.db.models.shop_application import ShopApplication


logger = get_logger("notification_client")


class NotificationClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.NOTIFICATION_URL).rstrip("/")
        self.enabled = settings.NOTIFICATION_ENABLED
        self.timeout = settings.NOTIFICATION_TIMEOUT_SECONDS
        self._headers = {"X-API-Key": settings.NOTIFICATION_API_KEY} if settings.NOTIFICATION_API_KEY else None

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

    async def send_application_received(
        self,
        *,
        application: ShopApplication,
        owner_email: str | None,
    ) -> None:
        if not owner_email:
            return
        await self._send(
            {
                "event_id": f"application-received-{application.id}",
                "event_type": "application.received",
                "template_key": "shop_application_received",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": {
                    "application_id": application.id,
                    "shop_name": application.shop_name,
                },
                "metadata": {
                    "source": settings.PROJECT_NAME,
                    "application_id": application.id,
                    "user_id": str(application.user_id),
                },
            }
        )

    async def send_application_approved(
        self,
        *,
        application: ShopApplication,
        owner_email: str | None,
        owner_name: str | None,
    ) -> None:
        if not owner_email:
            return
        await self._send(
            {
                "event_id": f"application-approved-{application.id}",
                "event_type": "application.approved",
                "template_key": "shop_application_approved",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": {
                    "owner_name": owner_name or "vendeur",
                    "shop_name": application.shop_name,
                    "tenant_id": application.tenant_id,
                },
                "metadata": {
                    "source": settings.PROJECT_NAME,
                    "application_id": application.id,
                    "user_id": str(application.user_id),
                },
            }
        )

    async def send_application_rejected(
        self,
        *,
        application: ShopApplication,
        owner_email: str | None,
        owner_name: str | None,
    ) -> None:
        if not owner_email:
            return
        await self._send(
            {
                "event_id": f"application-rejected-{application.id}",
                "event_type": "application.rejected",
                "template_key": "shop_application_rejected",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": {
                    "owner_name": owner_name or "vendeur",
                    "shop_name": application.shop_name,
                    "admin_notes": application.admin_notes or "",
                },
                "metadata": {
                    "source": settings.PROJECT_NAME,
                    "application_id": application.id,
                    "user_id": str(application.user_id),
                },
            }
        )

    async def send_admin_new_application(self, *, application: ShopApplication, owner_email: str | None) -> None:
        """Prévient l'équipe admin qu'une candidature vendeur attend une décision."""
        if not settings.ADMIN_ALERT_EMAILS:
            return
        await self._send(
            {
                "event_id": f"admin-application-received-{application.id}",
                "event_type": "admin.application_received",
                "template_key": "admin_alert",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": list(dict.fromkeys(settings.ADMIN_ALERT_EMAILS))},
                "variables": {
                    "title": f"Nouvelle candidature vendeur : {application.shop_name}",
                    "intro": "Une boutique attend votre décision. Vérifiez la pièce d'identité puis approuvez ou refusez.",
                    "rows": [
                        {"label": "Boutique", "value": application.shop_name},
                        {"label": "Candidat", "value": owner_email or "—"},
                        {"label": "Candidature", "value": f"n° {application.id}"},
                    ],
                    "action_label": "Examiner la candidature",
                    "admin_path": "/admin/demandes",
                },
                "metadata": {"source": settings.PROJECT_NAME, "application_id": application.id},
            }
        )

    async def _send(self, payload: dict) -> None:
        if not self.enabled:
            return

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.base_url}/notifications",
                    json=payload,
                    headers=self._headers,
                )
            response.raise_for_status()
        except Exception as exc:
            logger.error("notification enqueue failed event_type=%s error=%s", payload.get("event_type"), exc)


def _tenant_status_label(status: str) -> str:
    return {
        "active": "activée",
        "pending": "en attente",
        "suspended": "suspendue",
        "deleted": "supprimée",
    }.get(status, status)

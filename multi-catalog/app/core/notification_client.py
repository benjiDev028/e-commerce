import httpx

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("notification_client")


class NotificationClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.NOTIFICATION_URL).rstrip("/")
        self.enabled = settings.NOTIFICATION_ENABLED
        self.timeout = settings.NOTIFICATION_TIMEOUT_SECONDS
        self._headers = {"X-API-Key": settings.NOTIFICATION_API_KEY} if settings.NOTIFICATION_API_KEY else None

    async def send_low_stock_alert(
        self, *, product: dict, owner_email: str | None, owner_name: str | None, tenant_name: str | None,
    ) -> None:
        """product: {"product_id", "title", "tenant_id", "stock", "threshold"}."""
        if not owner_email:
            logger.info("Skipping low_stock notification without owner email product_id=%s", product["product_id"])
            return
        await self._send(
            {
                "event_id": f"low-stock-{product['product_id']}",
                "event_type": "product.low_stock",
                "template_key": "product_low_stock",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": {
                    "owner_name": owner_name or "vendeur",
                    "product_id": product["product_id"],
                    "product_name": product["title"],
                    "tenant_name": tenant_name or "",
                    "stock": product["stock"],
                    "threshold": product["threshold"],
                },
                "metadata": {
                    "source": settings.PROJECT_NAME,
                    "product_id": product["product_id"],
                    "tenant_id": product["tenant_id"],
                },
            }
        )

    async def send_out_of_stock_alert(
        self, *, product: dict, owner_email: str | None, owner_name: str | None, tenant_name: str | None,
    ) -> None:
        """product: {"product_id", "title", "tenant_id"}."""
        if not owner_email:
            logger.info("Skipping out_of_stock notification without owner email product_id=%s", product["product_id"])
            return
        await self._send(
            {
                "event_id": f"out-of-stock-{product['product_id']}",
                "event_type": "product.out_of_stock",
                "template_key": "product_out_of_stock",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": {
                    "owner_name": owner_name or "vendeur",
                    "product_id": product["product_id"],
                    "product_name": product["title"],
                    "tenant_name": tenant_name or "",
                },
                "metadata": {
                    "source": settings.PROJECT_NAME,
                    "product_id": product["product_id"],
                    "tenant_id": product["tenant_id"],
                },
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

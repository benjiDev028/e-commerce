from __future__ import annotations

from decimal import Decimal

import httpx

from app.core.config import settings
from app.core.logging import logger
from app.db.models.order import Order


class NotificationClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.notification_url).rstrip("/")
        self.enabled = settings.notification_enabled
        self.timeout = settings.notification_timeout_seconds

    async def send_order_email(
        self,
        *,
        order: Order,
        event_type: str,
        template_key: str,
        variables: dict | None = None,
        event_suffix: str | None = None,
    ) -> None:
        recipient = _customer_email(order)
        if not recipient:
            logger.info("Skipping order notification without customer email order_id=%s", order.id)
            return

        event_id = f"{event_type}-{order.id}"
        if event_suffix:
            event_id = f"{event_id}-{event_suffix}"

        await self._send(
            {
                "event_id": event_id,
                "event_type": event_type,
                "template_key": template_key,
                "locale": settings.notification_locale,
                "channels": ["email"],
                "recipients": {"email": [recipient]},
                "variables": _order_variables(order) | (variables or {}),
                "metadata": {
                    "source": settings.project_name,
                    "order_id": str(order.id),
                    "tenant_id": order.tenant_id,
                    "user_id": order.user_id,
                },
            }
        )

    async def _send(self, payload: dict) -> None:
        if not self.enabled:
            logger.info("notification skipped because notification_enabled=false")
            return

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(f"{self.base_url}/notifications", json=payload)
            response.raise_for_status()
        except Exception as exc:
            logger.error(
                "notification enqueue failed event_type=%s order_id=%s error=%s",
                payload.get("event_type"),
                payload.get("metadata", {}).get("order_id"),
                exc,
            )


def _customer_email(order: Order) -> str | None:
    snapshot = order.customer_snapshot or {}
    email = snapshot.get("email")
    return email if isinstance(email, str) and email else None


def _order_variables(order: Order) -> dict:
    snapshot = order.customer_snapshot or {}
    first_name = snapshot.get("first_name") or "client"
    return {
        "order_id": str(order.id),
        "customer_name": first_name,
        "first_name": first_name,
        "tenant_name": order.tenant_name_snapshot,
        "status": order.status,
        "status_label": _status_label(order.status),
        "total": _money(order.total),
        "currency": order.currency,
        "cancellation_reason": order.cancellation_reason or "",
    }


def _money(value) -> str:
    return f"{Decimal(value):.2f}"


def _status_label(status: str) -> str:
    labels = {
        "PENDING": "en attente",
        "CONFIRMED": "confirmee",
        "SHIPPED": "expediee",
        "DELIVERED": "livree",
        "CANCELLED": "annulee",
    }
    return labels.get(status, status.lower())

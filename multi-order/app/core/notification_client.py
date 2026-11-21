from __future__ import annotations

from decimal import Decimal
from urllib.parse import urljoin

import httpx

from app.core.config import settings
from app.core.logging import logger
from app.db.models.order import Order


class NotificationClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.notification_url).rstrip("/")
        self.enabled = settings.notification_enabled
        self.timeout = settings.notification_timeout_seconds
        self._headers = {"X-API-Key": settings.notification_api_key} if settings.notification_api_key else None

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

    async def send_tenant_order_received_email(self, *, order: Order, recipient: str, owner_name: str | None) -> None:
        if not recipient:
            logger.info("Skipping tenant order notification without recipient order_id=%s", order.id)
            return

        await self._send(
            {
                "event_id": f"tenant-order-received-{order.id}",
                "event_type": "tenant.order_received",
                "template_key": "tenant_order_received",
                "locale": settings.notification_locale,
                "channels": ["email"],
                "recipients": {"email": [recipient]},
                "variables": _order_variables(order)
                | {
                    "owner_name": owner_name or "vendeur",
                    "customer_email": _customer_email(order) or "",
                },
                "metadata": {
                    "source": settings.project_name,
                    "order_id": str(order.id),
                    "tenant_id": order.tenant_id,
                    "recipient_type": "tenant_owner",
                },
            }
        )

    async def send_tenant_email(
        self, *, order: Order, recipient: str, owner_name: str | None,
        event_type: str, template_key: str, event_suffix: str, variables: dict | None = None,
    ) -> None:
        """E-mail au propriétaire de la boutique (ex. nouvelle réclamation)."""
        if not recipient:
            return
        await self._send(
            {
                "event_id": f"{event_type}-{order.id}-{event_suffix}",
                "event_type": event_type,
                "template_key": template_key,
                "locale": settings.notification_locale,
                "channels": ["email"],
                "recipients": {"email": [recipient]},
                "variables": _order_variables(order) | {"owner_name": owner_name or "vendeur"} | (variables or {}),
                "metadata": {
                    "source": settings.project_name,
                    "order_id": str(order.id),
                    "tenant_id": order.tenant_id,
                    "recipient_type": "tenant_owner",
                },
            }
        )

    async def send_admin_alert(
        self, *, event_id: str, event_type: str, variables: dict, recipients: list[str] | None = None,
    ) -> None:
        """Alerte à l'équipe (modèle admin_alert : title, intro, rows, action_label, admin_path).
        Destinataires : admin@ par défaut, ou la liste donnée (ex. refund@)."""
        recipients = list(dict.fromkeys(settings.admin_alert_emails if recipients is None else recipients))
        if not recipients:
            return
        await self._send(
            {
                "event_id": event_id,
                "event_type": event_type,
                "template_key": "admin_alert",
                "locale": settings.notification_locale,
                "channels": ["email"],
                "recipients": {"email": recipients},
                "variables": variables,
                "metadata": {"source": settings.project_name, "recipient_type": "admin"},
            }
        )

    async def _send(self, payload: dict) -> None:
        if not self.enabled:
            logger.info("notification skipped because notification_enabled=false")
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
    items = [_order_item_variables(item) for item in order.items]
    delivery_summary = _delivery_summary(order)
    return {
        "order_id": str(order.id),
        "order_number": order.order_code or str(order.id).split("-")[0].upper(),
        "customer_name": first_name,
        "first_name": first_name,
        "customer_email": snapshot.get("email") or "",
        "tenant_name": order.tenant_name_snapshot,
        "status": order.status,
        "status_label": _status_label(order.status),
        # Commande livrée d'un client connecté : invitation à laisser un avis
        "can_review": order.status == "DELIVERED" and bool(order.user_id),
        "total": _money(order.total),
        "subtotal": _money(order.subtotal),
        "delivery_fee": _money(order.delivery_fee),
        # Frais de service inclus dans le total (affichés « dont frais de service »)
        "service_fee": _money(order.service_fee_amount) if getattr(order, "service_fee_amount", None) else None,
        "delivery_method": order.delivery_method,
        "delivery_method_label": _delivery_method_label(order.delivery_method),
        "delivery_summary": delivery_summary,
        "has_delivery_summary": bool(delivery_summary),
        "currency": order.currency,
        "cancellation_reason": order.cancellation_reason or "",
        "items": items,
        "items_count": len(items),
        "has_items": bool(items),
    }


def _order_item_variables(item) -> dict:
    image_url = _absolute_image_url(item.image_snapshot)
    variant_options = _variant_options(item.selected_attributes)
    return {
        "product_id": item.product_id,
        "product_name": item.title_snapshot,
        "variant_options": variant_options,
        "has_variant_options": bool(variant_options),
        "image_url": image_url or "",
        "has_image": bool(image_url),
        "qty": item.qty,
        "unit_price": _money(item.unit_price_snapshot),
        "line_total": _money(item.line_total),
    }


def _absolute_image_url(value: str | None) -> str | None:
    if not value:
        return None
    if value.startswith(("http://", "https://")):
        return value
    base = settings.catalog_public_url.rstrip("/") + "/"
    return urljoin(base, value.lstrip("/"))


def _money(value) -> str:
    return f"{Decimal(value):.2f}"


def _variant_options(selected_attributes: dict | None) -> list[dict[str, str]]:
    if not selected_attributes:
        return []
    return [
        {"name": str(name), "value": str(value)}
        for name, value in selected_attributes.items()
        if value is not None and str(value)
    ]


def _delivery_method_label(method: str) -> str:
    labels = {
        "HOME": "Livraison à domicile",
        "PICKUP": "Retrait en boutique",
    }
    return labels.get(method, method)


def _delivery_summary(order: Order) -> str:
    snapshot = order.address_snapshot if order.delivery_method == "HOME" else order.pickup_snapshot
    if not isinstance(snapshot, dict):
        return ""

    parts = [
        snapshot.get("street") or snapshot.get("address") or snapshot.get("line1"),
        snapshot.get("commune"),
        snapshot.get("city"),
        snapshot.get("province") or snapshot.get("state"),
        snapshot.get("postal_code") or snapshot.get("zip"),
    ]
    summary = ", ".join(str(part) for part in parts if part)
    if summary:
        return summary
    if snapshot.get("address_id"):
        return f"Adresse enregistree #{snapshot['address_id']}"
    if snapshot.get("name"):
        return str(snapshot["name"])
    return ""


def _status_label(status: str) -> str:
    labels = {
        "PENDING": "en attente",
        "CONFIRMED": "confirmée",
        "SHIPPED": "expédiée",
        "DELIVERED": "livrée",
        "CANCELLED": "annulée",
    }
    return labels.get(status, status.lower())

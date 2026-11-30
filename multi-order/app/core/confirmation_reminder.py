"""Commandes payées que la boutique n'a pas encore confirmées.

Depuis le 2026-11-16, une commande payée reste EN ATTENTE jusqu'à la décision
de la boutique. Pour qu'elle ne reste pas bloquée :
  - après ORDER_CONFIRM_REMINDER_HOURS : rappel e-mail au vendeur ;
  - après ORDER_CONFIRM_ADMIN_ALERT_HOURS : alerte à l'équipe admin.
Chaque envoi est noté dans les métadonnées de l'événement PAID (une seule fois).
"""
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.config import settings

logger = logging.getLogger("order.confirmation_reminder")


def due_actions(paid_at: datetime, meta: dict, now: datetime) -> list[str]:
    """Actions à faire pour une commande payée non confirmée : « owner », « admin »."""
    age = now - paid_at
    actions = []
    if age >= timedelta(hours=settings.order_confirm_reminder_hours) and not meta.get("owner_reminded_at"):
        actions.append("owner")
    if age >= timedelta(hours=settings.order_confirm_admin_alert_hours) and not meta.get("admin_alerted_at"):
        actions.append("admin")
    return actions


async def remind_unconfirmed_once() -> int:
    """Un passage : envoie les rappels dus, retourne le nombre d'envois."""
    from app.db.database import AsyncSessionLocal
    from app.db.models.order import Order
    from app.db.models.order_event import OrderEvent
    from app.services.order_service import OrderService

    now = datetime.now(timezone.utc)
    oldest = now - timedelta(hours=settings.order_confirm_reminder_hours)
    sent = 0
    try:
        async with AsyncSessionLocal() as db:
            rows = (await db.execute(
                select(OrderEvent, Order)
                .join(Order, Order.id == OrderEvent.order_id)
                .options(selectinload(Order.items))
                .where(
                    OrderEvent.event_type == "PAID",
                    OrderEvent.created_at <= oldest,
                    Order.status == "PENDING",
                    Order.payment_status == "PAID",
                )
            )).all()
            service = OrderService(db)
            for event, order in rows:
                meta = dict(event.metadata_ or {})
                actions = due_actions(event.created_at, meta, now)
                if not actions:
                    continue
                hours = int((now - event.created_at).total_seconds() // 3600)
                if "owner" in actions:
                    _contact, owner = await service._get_tenant_owner_contact(order)
                    if owner and owner.email:
                        owner_name = " ".join(p for p in [owner.first_name, owner.last_name] if p) or None
                        await service.notifications.send_tenant_email(
                            order=order, recipient=str(owner.email), owner_name=owner_name,
                            event_type="tenant.order_confirm_reminder", template_key="tenant_order_reminder",
                            event_suffix="reminder", variables={"hours": settings.order_confirm_reminder_hours},
                        )
                    meta["owner_reminded_at"] = now.isoformat()
                    sent += 1
                if "admin" in actions:
                    await service.notifications.send_admin_alert(
                        event_id=f"admin.order_unconfirmed-{order.id}",
                        event_type="admin.order_unconfirmed",
                        variables={
                            "title": f"Commande payée non confirmée : #{order.order_code}",
                            "intro": (
                                f"La boutique n'a pas confirmé cette commande payée depuis {hours} h. "
                                "Contactez-la, ou annulez la commande pour rembourser le client."
                            ),
                            "rows": [
                                {"label": "Commande", "value": f"#{order.order_code}"},
                                {"label": "Boutique", "value": order.tenant_name_snapshot},
                                {"label": "Montant", "value": f"{order.total} {order.currency}"},
                                {"label": "Payée depuis", "value": f"{hours} h"},
                            ],
                            "action_label": "Voir la commande",
                            "admin_path": f"/admin/orders/{order.id}",
                        },
                    )
                    meta["admin_alerted_at"] = now.isoformat()
                    sent += 1
                event.metadata_ = meta  # nouvelle valeur : JSONB détecté comme modifié
            await db.commit()
        if sent:
            logger.info("Rappels de confirmation : %d envoi(s)", sent)
        return sent
    except Exception as exc:  # noqa: BLE001 — réessayé au prochain passage
        logger.error("Rappels de confirmation: %s", exc)
        return 0

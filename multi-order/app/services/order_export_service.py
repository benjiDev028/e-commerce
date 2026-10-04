"""Exports des commandes et des articles vendus (CSV / Excel)."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.tabular_export import Column
from app.db.models.order import Order

MAX_ROWS = 50_000

STATUS = {"PENDING": "En attente", "CONFIRMED": "Confirmée", "SHIPPED": "Expédiée",
          "DELIVERED": "Livrée", "CANCELLED": "Annulée"}
TIMING = {"PAY_NOW": "Paiement immédiat", "PAY_ON_DELIVERY": "Paiement à la livraison"}
PAYMENT_STATUS = {"UNPAID": "Non payée", "PENDING": "En cours", "PAID": "Payée",
                  "FAILED": "Échec", "EXPIRED": "Expirée"}
METHOD = {"mobile_money": "Mobile Money", "card": "Carte"}
DELIVERY = {"HOME": "Livraison à domicile", "PICKUP": "Retrait en boutique"}

ORDER_COLUMNS = [
    Column("created_at", "Date", "datetime"),
    Column("order_code", "Commande"),
    Column("tenant_id", "ID boutique", "int"),
    Column("tenant_name", "Boutique"),
    Column("status", "Statut"),
    Column("payment_timing", "Mode de paiement"),
    Column("payment_method", "Moyen"),
    Column("payment_status", "Paiement"),
    Column("customer_name", "Client"),
    Column("customer_email", "Email client"),
    Column("guest", "Sans compte"),
    Column("delivery_method", "Livraison"),
    Column("city", "Ville"),
    Column("items_count", "Articles", "int", total=True),
    Column("subtotal", "Sous-total", "money", total=True),
    Column("delivery_fee", "Frais de livraison", "money", total=True),
    Column("total", "Total", "money", total=True),
    Column("currency", "Devise"),
    Column("confirmed_at", "Confirmée le", "datetime"),
    Column("shipped_at", "Expédiée le", "datetime"),
    Column("delivered_at", "Livrée le", "datetime"),
    Column("hours_to_delivery", "Délai de livraison (h)", "int"),
    Column("cancellation_reason", "Motif d'annulation"),
]
ITEM_COLUMNS = [
    Column("created_at", "Date", "datetime"),
    Column("order_code", "Commande"),
    Column("tenant_name", "Boutique"),
    Column("order_status", "Statut commande"),
    Column("product_id", "ID produit"),
    Column("product_name", "Produit"),
    Column("options", "Options"),
    Column("qty", "Quantité", "int", total=True),
    Column("unit_price", "Prix unitaire", "money"),
    Column("line_total", "Total ligne", "money", total=True),
    Column("currency", "Devise"),
]


def _period(date_from, date_to):
    start = datetime.combine(date_from, time.min, tzinfo=timezone.utc) if date_from else None
    end = datetime.combine(date_to, time.min, tzinfo=timezone.utc) + timedelta(days=1) if date_to else None
    return start, end


def export_filename(prefix: str, date_from: Optional[date], date_to: Optional[date]) -> str:
    return f"zariha-{prefix}-{date_from or 'debut'}_{date_to or date.today()}"


def _event_date(order: Order, event_type: str):
    dates = [e.created_at for e in (order.events or []) if e.event_type == event_type and e.created_at]
    return max(dates) if dates else None


def _options(item) -> str:
    attrs = item.selected_attributes or {}
    if isinstance(attrs, dict):
        return ", ".join(f"{k} : {v}" for k, v in attrs.items())
    if isinstance(attrs, list):
        return ", ".join(f"{a.get('name')} : {a.get('value')}" for a in attrs if isinstance(a, dict))
    return ""


class OrderExportService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def _orders(self, date_from, date_to, tenant_id, status) -> list[Order]:
        start, end = _period(date_from, date_to)
        q = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .order_by(Order.created_at)
        )
        if start:
            q = q.where(Order.created_at >= start)
        if end:
            q = q.where(Order.created_at < end)
        if tenant_id is not None:
            q = q.where(Order.tenant_id == tenant_id)
        if status:
            q = q.where(Order.status == status)
        return list((await self.db.execute(q.limit(MAX_ROWS))).scalars().all())

    async def orders(self, date_from=None, date_to=None, tenant_id=None, status=None) -> list[dict]:
        rows = []
        for o in await self._orders(date_from, date_to, tenant_id, status):
            customer = o.customer_snapshot or {}
            address = (o.address_snapshot if o.delivery_method == "HOME" else o.pickup_snapshot) or {}
            delivered = _event_date(o, "DELIVERED")
            method = (o.payment_method or {}).get("method") if isinstance(o.payment_method, dict) else None
            rows.append({
                "created_at": o.created_at, "order_code": o.order_code, "tenant_id": o.tenant_id,
                "tenant_name": o.tenant_name_snapshot, "status": STATUS.get(o.status, o.status),
                "payment_timing": TIMING.get(o.payment_timing, o.payment_timing),
                "payment_method": METHOD.get(method, method or ""),
                "payment_status": PAYMENT_STATUS.get(o.payment_status, o.payment_status),
                "customer_name": " ".join(p for p in [customer.get("first_name"), customer.get("last_name")] if p),
                "customer_email": customer.get("email") or "",
                "guest": "Oui" if not o.user_id else "Non",
                "delivery_method": DELIVERY.get(o.delivery_method, o.delivery_method),
                "city": address.get("city") if isinstance(address, dict) else "",
                "items_count": sum(i.qty for i in o.items or []),
                "subtotal": o.subtotal, "delivery_fee": o.delivery_fee, "total": o.total, "currency": o.currency,
                "confirmed_at": _event_date(o, "CONFIRMED"), "shipped_at": _event_date(o, "SHIPPED"),
                "delivered_at": delivered,
                "hours_to_delivery": int((delivered - o.created_at).total_seconds() // 3600) if delivered else None,
                "cancellation_reason": o.cancellation_reason or "",
            })
        return rows

    async def items(self, date_from=None, date_to=None, tenant_id=None, status=None) -> list[dict]:
        rows = []
        for o in await self._orders(date_from, date_to, tenant_id, status):
            for i in o.items or []:
                rows.append({
                    "created_at": o.created_at, "order_code": o.order_code, "tenant_name": o.tenant_name_snapshot,
                    "order_status": STATUS.get(o.status, o.status), "product_id": i.product_id,
                    "product_name": i.title_snapshot, "options": _options(i), "qty": i.qty,
                    "unit_price": i.unit_price_snapshot, "line_total": i.line_total, "currency": o.currency,
                })
        return rows

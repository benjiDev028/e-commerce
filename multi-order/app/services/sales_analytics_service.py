"""Statistiques de vente d'une boutique sur une période, comparées à la précédente.

Définitions (documentées dans la page) :
- chiffre d'affaires : total des commandes PAYÉES et non annulées ;
- commandes : commandes non annulées passées sur la période ;
- panier moyen : chiffre d'affaires / commandes payées ;
- taux d'annulation : annulées / toutes les commandes de la période.
"""
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models.order import Order

ZERO = Decimal("0")
MAX_ORDERS = 20_000
PAYMENT_LABELS = {
    ("PAY_NOW", "card"): "Carte",
    ("PAY_NOW", "mobile_money"): "Mobile Money",
    ("PAY_ON_DELIVERY", None): "À la livraison",
}


def _is_paid(o: Order) -> bool:
    return o.payment_status == "PAID" and o.status != "CANCELLED"


def _payment_label(o: Order) -> str:
    if o.payment_timing == "PAY_ON_DELIVERY":
        return "À la livraison"
    method = o.payment_method.get("method") if isinstance(o.payment_method, dict) else None
    return PAYMENT_LABELS.get(("PAY_NOW", method), "Paiement en ligne")


def _customer_key(o: Order) -> str | None:
    if o.user_id:
        return f"u:{o.user_id}"
    email = (o.customer_snapshot or {}).get("email")
    return f"e:{email.lower()}" if email else None


def _delivery_hours(o: Order) -> float | None:
    dates = [e.created_at for e in (o.events or []) if e.event_type == "DELIVERED" and e.created_at]
    return (max(dates) - o.created_at).total_seconds() / 3600 if dates else None


def _kpis(orders: list[Order]) -> dict:
    active = [o for o in orders if o.status != "CANCELLED"]
    paid = [o for o in orders if _is_paid(o)]
    revenue = sum((Decimal(str(o.total)) for o in paid), ZERO)
    cancelled = sum(1 for o in orders if o.status == "CANCELLED")
    hours = [h for h in (_delivery_hours(o) for o in orders) if h is not None]
    customers = Counter(k for k in (_customer_key(o) for o in active) if k)
    return {
        "revenue": revenue,
        "orders": len(active),
        "paid_orders": len(paid),
        "average_basket": (revenue / len(paid)).quantize(Decimal("0.01")) if paid else ZERO,
        "cancellation_rate": round(cancelled / len(orders) * 100, 1) if orders else 0.0,
        "avg_delivery_hours": round(sum(hours) / len(hours), 1) if hours else None,
        "customers": len(customers),
        "repeat_customers": sum(1 for n in customers.values() if n > 1),
        "awaiting_payment": sum(1 for o in active if o.payment_status != "PAID" and o.payment_timing == "PAY_NOW"),
    }


class SalesAnalyticsService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def _orders(self, tenant_id: int | None, start: datetime, end: datetime) -> list[Order]:
        q = (
            select(Order)
            .options(selectinload(Order.items), selectinload(Order.events))
            .where(Order.created_at >= start, Order.created_at < end)
        )
        if tenant_id is not None:
            q = q.where(Order.tenant_id == tenant_id)
        return list((await self.db.execute(q.limit(MAX_ORDERS))).scalars().all())

    async def summary(self, tenant_id: int | None, days: int, today: date | None = None) -> dict:
        today = today or datetime.now(timezone.utc).date()
        end = datetime.combine(today + timedelta(days=1), time.min, tzinfo=timezone.utc)
        start = end - timedelta(days=days)
        prev_start = start - timedelta(days=days)

        current = await self._orders(tenant_id, start, end)
        previous = await self._orders(tenant_id, prev_start, start)
        return build_summary(current, previous, start, end, days)


def build_summary(current: list[Order], previous: list[Order], start: datetime, end: datetime, days: int) -> dict:
    # Série temporelle : par jour jusqu'à 60 jours, par semaine au-delà.
    weekly = days > 60
    step = timedelta(days=7 if weekly else 1)
    buckets: dict[date, dict] = {}
    cursor = start
    while cursor < end:
        buckets[cursor.date()] = {"date": cursor.date().isoformat(), "revenue": ZERO, "orders": 0}
        cursor += step
    keys = sorted(buckets)

    def bucket_of(d: datetime) -> date:
        day = d.astimezone(timezone.utc).date()
        candidates = [k for k in keys if k <= day]
        return candidates[-1] if candidates else keys[0]

    products: dict[str, dict] = defaultdict(lambda: {"name": "", "qty": 0, "revenue": ZERO})
    payments: dict[str, dict] = defaultdict(lambda: {"orders": 0, "revenue": ZERO})
    cities: Counter = Counter()
    delivery: Counter = Counter()
    statuses: Counter = Counter()

    for o in current:
        statuses[o.status] += 1
        if o.status == "CANCELLED":
            continue
        b = buckets[bucket_of(o.created_at)]
        b["orders"] += 1
        delivery["Retrait en boutique" if o.delivery_method == "PICKUP" else "Livraison à domicile"] += 1
        address = (o.address_snapshot if o.delivery_method == "HOME" else o.pickup_snapshot) or {}
        if isinstance(address, dict) and address.get("city"):
            cities[str(address["city"]).strip().title()] += 1
        if not _is_paid(o):
            continue
        total = Decimal(str(o.total))
        b["revenue"] += total
        pay = payments[_payment_label(o)]
        pay["orders"] += 1
        pay["revenue"] += total
        for item in o.items or []:
            p = products[item.product_id]
            p["name"] = item.title_snapshot
            p["qty"] += item.qty
            p["revenue"] += Decimal(str(item.line_total))

    currency = next((o.currency for o in current), None) or next((o.currency for o in previous), "USD")
    top_products = sorted(products.items(), key=lambda kv: kv[1]["revenue"], reverse=True)[:10]
    return {
        "period": {"from": start.date().isoformat(), "to": (end - timedelta(days=1)).date().isoformat(),
                   "days": days, "granularity": "week" if weekly else "day"},
        "currency": currency,
        "kpis": _kpis(current),
        "previous": _kpis(previous),
        "series": [buckets[k] for k in keys],
        "top_products": [{"product_id": pid, **data} for pid, data in top_products],
        "payment_methods": [{"label": k, **v} for k, v in sorted(payments.items(), key=lambda kv: -kv[1]["revenue"])],
        "delivery_methods": [{"label": k, "orders": n} for k, n in delivery.most_common()],
        "top_cities": [{"label": k, "orders": n} for k, n in cities.most_common(5)],
        "statuses": dict(statuses),
    }

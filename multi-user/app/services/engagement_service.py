"""Relances email : panier abandonné et alertes favoris (baisse de prix, retour en stock).

Une passe = run_once(). Le worker (app/core/engagement_worker.py) l'appelle à
intervalle régulier. Chaque envoi est d'abord inscrit dans marketing_email_log :
la contrainte (kind, ref) garantit un seul email même si la passe est rejouée.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

import httpx
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import settings
from app.core.logging import get_logger
from app.core.notification_client import NotificationClient
from app.core.unsubscribe import unsubscribe_path
from app.db.models.marketing_email_log import MarketingEmailLog
from app.db.models.user import User
from app.db.models.wishlist import WishlistItem

logger = get_logger("engagement")

CART_IDLE_HOURS = 24
CART_MAX_IDLE_HOURS = 72          # au-delà, trop tard pour relancer
PRICE_DROP_RATIO = Decimal("0.9")  # alerte à partir de -10 %
MAX_ITEMS_IN_EMAIL = 5
LOOKUP_BATCH = 500


def _money(amount, currency: str) -> str:
    return f"{Decimal(str(amount)):.2f} {currency}"


def _old_client_price(snapshot: dict, product: dict) -> Decimal:
    """Ancien prix client : celui gardé dans le favori, sinon l'ancien prix vendeur
    avec les frais du jour (favoris enregistrés avant les frais client)."""
    if snapshot.get("client_price") is not None:
        return Decimal(str(snapshot["client_price"]))
    old = Decimal(str(snapshot.get("price") or 0))
    seller, client = Decimal(str(product["price"])), product.get("client_price")
    if client is None or seller <= 0:
        return old
    return (old * Decimal(str(client)) / seller).quantize(Decimal("0.01"))


def _internal_headers() -> dict:
    return {"X-Internal-Api-Key": settings.INTERNAL_API_KEY}


def wishlist_alerts_for(items: list[WishlistItem], current: dict[str, dict]) -> list[tuple[WishlistItem, dict, str]]:
    """Favoris à signaler : (favori, produit actuel, raison).

    - price_drop : prix actuel ≤ 90 % du prix au moment de la mise en favori (même devise)
    - back_in_stock : épuisé lors du dernier relevé, disponible maintenant
    """
    alerts = []
    for item in items:
        product = current.get(str(item.product_id))
        if not product or not product["available"]:
            continue
        snap = item.snapshot or {}
        saved_stock = snap.get("stock")
        if saved_stock == 0 and product["stock"] > 0:
            alerts.append((item, product, "back_in_stock"))
            continue
        try:
            saved_price = Decimal(str(snap.get("price")))
        except Exception:
            continue
        if (
            product["stock"] > 0
            and snap.get("currency") == product["currency"]
            and Decimal(str(product["price"])) <= saved_price * PRICE_DROP_RATIO
        ):
            alerts.append((item, product, "price_drop"))
    return alerts


class EngagementService:
    def __init__(self, db: AsyncSession, notifier: NotificationClient | None = None):
        self.db = db
        self.notifier = notifier or NotificationClient()

    async def run_once(self) -> dict:
        return {
            "cart_reminders": await self.send_cart_reminders(),
            "wishlist_alerts": await self.send_wishlist_alerts(),
        }

    # ── Journal anti-doublon ─────────────────────────────────────────────────
    async def _claim(self, user_id: UUID, kind: str, ref: str) -> bool:
        """Réserve l'envoi (kind, ref). False si déjà envoyé."""
        stmt = (
            insert(MarketingEmailLog)
            .values(user_id=user_id, kind=kind, ref=ref[:120])
            .on_conflict_do_nothing(constraint="uq_marketing_email_log_kind_ref")
            .returning(MarketingEmailLog.id)
        )
        claimed = (await self.db.execute(stmt)).scalar_one_or_none() is not None
        await self.db.commit()
        return claimed

    async def _recipients(self, user_ids: set[UUID]) -> dict[UUID, User]:
        if not user_ids:
            return {}
        rows = (await self.db.execute(
            select(User).where(User.id.in_(user_ids), User.is_active.is_(True), User.marketing_emails.is_(True))
        )).scalars().all()
        return {u.id: u for u in rows}

    # ── Panier abandonné ─────────────────────────────────────────────────────
    async def send_cart_reminders(self) -> int:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{settings.CART_SERVICE_URL}/internal/carts/abandoned",
                params={"idle_hours": CART_IDLE_HOURS, "max_idle_hours": CART_MAX_IDLE_HOURS},
                headers=_internal_headers(),
            )
        resp.raise_for_status()
        carts = resp.json()

        users = await self._recipients({UUID(c["user_id"]) for c in carts})
        sent = 0
        for cart in carts:
            user = users.get(UUID(cart["user_id"]))
            if user is None or not cart["items"]:
                continue
            activity = int(datetime.fromisoformat(cart["last_activity"]).timestamp())
            if not await self._claim(user.id, "cart_reminder", f"{cart['cart_id']}:{activity}"):
                continue
            items = cart["items"]
            await self.notifier.send_email(
                event_id=f"cart-reminder-{cart['cart_id']}-{activity}",
                event_type="cart.abandoned",
                user=user,
                template_key="cart_reminder",
                variables={
                    "items": [
                        {"title": i["title"], "qty": i["qty"], "image": i.get("image") or "",
                         "price": _money(Decimal(str(i["unit_price"])) * i["qty"], i["currency"])}
                        for i in items[:MAX_ITEMS_IN_EMAIL]
                    ],
                    "items_count": sum(i["qty"] for i in items),
                    "plural": sum(i["qty"] for i in items) > 1,
                    "more_items": max(0, len(items) - MAX_ITEMS_IN_EMAIL),
                    "unsubscribe_path": unsubscribe_path(user.id),
                },
            )
            sent += 1
        return sent

    # ── Alertes favoris ──────────────────────────────────────────────────────
    async def _lookup(self, product_ids: list[str]) -> dict[str, dict]:
        current: dict[str, dict] = {}
        async with httpx.AsyncClient(timeout=10.0) as client:
            for start in range(0, len(product_ids), LOOKUP_BATCH):
                resp = await client.post(
                    f"{settings.CATALOG_SERVICE_URL}/v1/internal/products/lookup",
                    json={"ids": product_ids[start:start + LOOKUP_BATCH]},
                    headers=_internal_headers(),
                )
                resp.raise_for_status()
                current.update({p["id"]: p for p in resp.json()})
        return current

    async def send_wishlist_alerts(self) -> int:
        rows = (await self.db.execute(
            select(WishlistItem)
            .join(User, User.id == WishlistItem.user_id)
            .where(User.is_active.is_(True), User.marketing_emails.is_(True))
        )).scalars().all()
        if not rows:
            return 0

        current = await self._lookup(sorted({str(r.product_id) for r in rows}))
        by_user: dict[UUID, list[WishlistItem]] = defaultdict(list)
        for row in rows:
            by_user[row.user_id].append(row)
        users = await self._recipients(set(by_user))

        sent = 0
        for user_id, items in by_user.items():
            # Produit épuisé : on le note, pour signaler son retour en stock plus tard
            for item in items:
                product = current.get(str(item.product_id))
                if product and product["stock"] == 0 and (item.snapshot or {}).get("stock") != 0:
                    item.snapshot = {**item.snapshot, "stock": 0}
                    flag_modified(item, "snapshot")
            await self.db.commit()

            user = users.get(user_id)
            alerts = wishlist_alerts_for(items, current)
            if user is None or not alerts:
                continue
            # Au plus un email d'alertes par jour et par client
            if not await self._claim(user_id, "wishlist_alert", f"{user_id}:{date.today().isoformat()}"):
                continue

            alerts = alerts[:MAX_ITEMS_IN_EMAIL]
            await self.notifier.send_email(
                event_id=f"wishlist-alert-{user_id}-{date.today().isoformat()}",
                event_type="wishlist.alert",
                user=user,
                template_key="wishlist_alert",
                variables={
                    "items": [
                        {
                            "title": product["title"],
                            "price_drop": reason == "price_drop",
                            "back_in_stock": reason == "back_in_stock",
                            # Affichage en prix client (frais inclus) ; la détection de baisse
                            # reste sur le prix vendeur (indépendante des changements de taux).
                            "old_price": _money(_old_client_price(item.snapshot, product), product["currency"]),
                            "new_price": _money(product.get("client_price") or product["price"], product["currency"]),
                        }
                        for item, product, reason in alerts
                    ],
                    "unsubscribe_path": unsubscribe_path(user_id),
                },
            )
            # Nouvelle référence : la même baisse ne sera pas signalée deux fois
            for item, product, _ in alerts:
                item.snapshot = {**item.snapshot, "price": str(product["price"]), "stock": product["stock"],
                                 "client_price": str(product.get("client_price") or product["price"])}
                flag_modified(item, "snapshot")
            await self.db.commit()
            sent += 1
        return sent

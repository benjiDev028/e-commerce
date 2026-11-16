"""
Worker d'expiration des commandes PAY_NOW jamais payées.

Les commandes du parcours client en paiement immédiat (payment_timing=PAY_NOW)
décrementent le stock à la création. Si le client ne paie jamais, ce stock restait
verrouillé indéfiniment (aucun statut EXPIRED exploité).

Ce worker (scan périodique) :
  1. Cible : PENDING + PAY_NOW + payment_status IN (UNPAID, PENDING) + créée il y a
     plus de ORDER_EXPIRY_MINUTES.
  2. Restaure le stock via le service catalog (best-effort).
  3. Passe payment_status=EXPIRED et status=CANCELLED (avec cancellation_reason +
     cancelled_by pour satisfaire la CHECK constraint orders).
  4. Émet un OrderEvent CANCELLED et notifie le client (best-effort).
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from app.core.config import settings

logger = logging.getLogger("order.expiry_worker")

_task: asyncio.Task | None = None


async def should_expire(order_id: str) -> bool:
    """False si la commande ne doit pas (encore) être annulée :
    - payée (le payment.completed arrive et la confirme) ;
    - tentative de paiement encore en attente chez MaishaPay (moins de
      ORDER_PAYMENT_PENDING_MAX_HOURS depuis la dernière tentative) ;
    - service payment injoignable (impossible de savoir si le client a payé).
    Au-delà, une tentative en attente n'empêche plus l'annulation (le stock ne reste pas bloqué indéfiniment ; un paiement
    arrivé ensuite est signalé « remboursement requis »)."""
    from app.core.payment_client import PaymentServiceUnavailable, fetch_order_payment_status

    try:
        info = await fetch_order_payment_status(order_id)
    except PaymentServiceUnavailable as exc:
        logger.warning("Expiration order_id=%s reportée — payment injoignable: %s", order_id, exc)
        return False
    status = info.get("status")
    if status == "PAID":
        logger.info("Expiration order_id=%s annulée — paiement confirmé chez MaishaPay", order_id)
        return False
    if status == "PENDING":
        try:
            last = datetime.fromisoformat(info.get("last_activity_at"))
        except (TypeError, ValueError):
            return False
        if datetime.now(timezone.utc) - last < timedelta(hours=settings.order_payment_pending_max_hours):
            return False
    return True


async def _expire_candidates_once() -> int:
    """Un seul passage : expire les commandes dues, retourne le nombre traité."""
    from app.core.catalog_client import restore_stock
    from app.db.database import AsyncSessionLocal
    from app.db.models.order_event import OrderEvent
    from app.enums.order_event_type import OrderEventType
    from app.repositories.order_repository import OrderRepository
    from app.services.order_service import OrderService

    before = datetime.now(timezone.utc) - timedelta(minutes=settings.order_expiry_minutes)
    expired = 0

    try:
        async with AsyncSessionLocal() as db:
            repo = OrderRepository(db)
            service = OrderService(db)
            candidates = await repo.find_expirable_pending_orders(before=before)

            for order in candidates:
                # 0. Le client a peut-être payé (callback perdu, PIN validé tard) :
                #    on demande au service payment, qui vérifie chez MaishaPay.
                if not await should_expire(str(order.id)):
                    continue

                # 1. Restaurer le stock AVANT de verrouiller le statut (best-effort :
                #    si le catalog est down, le stock sera restauré manuellement).
                await restore_stock(
                    [{"product_id": item.product_id, "qty": item.qty} for item in order.items]
                )

                # 2. Paiement expiré + annulation système. Le statut commande ne peut
                #    pas être EXPIRED (CHECK status IN (PENDING,...CANCELLED)) → on passe
                #    par CANCELLED avec raison + actor système.
                order.payment_status = "EXPIRED"
                order.status = "CANCELLED"
                order.cancellation_reason = "Paiement expiré — commande annulée automatiquement"
                order.cancelled_by = "system:order-expiry"
                order.events.append(OrderEvent(
                    order_id=str(order.id),
                    event_type=OrderEventType.CANCELLED.value,
                    triggered_by="system:order-expiry",
                    metadata_={"reason": "payment_expired", "previous_status": "PENDING"},
                ))

                # 3. Notifier le client (best-effort).
                await service._notify_order_cancelled(order)
                expired += 1

            await db.commit()

        if expired:
            logger.info("Expiration : %d commande(s) PAY_NOW non payée(s) annulée(s)", expired)
        return expired
    except Exception as exc:
        logger.error("Sweep expiration commandes: %s", exc)
        return 0


async def _expiry_loop() -> None:
    while True:
        try:
            await _expire_candidates_once()
            from app.core.confirmation_reminder import remind_unconfirmed_once
            await remind_unconfirmed_once()
        except asyncio.CancelledError:
            logger.info("Worker expiration commandes arrêté")
            raise
        await asyncio.sleep(settings.order_expiry_scan_seconds)


def start_worker() -> None:
    global _task
    if _task and not _task.done():
        return
    _task = asyncio.create_task(_expiry_loop())
    logger.info(
        "Worker expiration commandes démarré (scan=%ss, seuil=%smin)",
        settings.order_expiry_scan_seconds,
        settings.order_expiry_minutes,
    )


async def stop_worker() -> None:
    global _task
    if _task and not _task.done():
        _task.cancel()
        try:
            await _task
        except asyncio.CancelledError:
            pass
    logger.info("Worker expiration commandes arrêté")
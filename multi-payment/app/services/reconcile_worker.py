"""Réconciliation des paiements en attente, en arrière-plan.

Sans ça, un paiement n'était vérifié chez MaishaPay que lorsqu'une page était
ouverte (checkout, lien de paiement, page de retour). Client qui valide son PIN
puis ferme le navigateur + callback perdu → paiement PENDING pour toujours,
commande annulée par l'expiration alors que l'argent est encaissé.

Chaque cycle relit les paiements PENDING (avec une référence MaishaPay) et les
vérifie par Transaction Lookup, de plus en plus espacé avec l'âge du paiement.
Plusieurs workers uvicorn tournent en parallèle : chaque paiement est verrouillé
(FOR UPDATE SKIP LOCKED) le temps de sa vérification, jamais traité deux fois.
"""
import asyncio
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.core.config import settings
from app.core.logging import get_logger
from app.db.models.payment import Payment

logger = get_logger("reconcile_worker")

BATCH_SIZE = 100


def check_interval(age: timedelta) -> timedelta:
    """Écart entre deux vérifications : serré au début (le client attend), puis espacé."""
    if age < timedelta(hours=1):
        return timedelta(seconds=settings.RECONCILE_INTERVAL_SECONDS)
    if age < timedelta(days=1):
        return timedelta(minutes=15)
    return timedelta(hours=2)


def is_due(payment: Payment, now: datetime) -> bool:
    last = (payment.metadata_ or {}).get("last_reconcile_at")
    if not last:
        return True
    try:
        last_dt = datetime.fromisoformat(last)
    except (TypeError, ValueError):
        return True
    reference_time = payment.updated_at or payment.created_at or now
    return now - last_dt >= check_interval(now - reference_time)


async def reconcile_cycle() -> int:
    """Un passage : vérifie les paiements PENDING dus. Retourne le nombre vérifié."""
    from app.db.database import async_session
    from app.services.payment_service import PaymentService

    now = datetime.now(timezone.utc)
    oldest = now - timedelta(days=settings.RECONCILE_MAX_AGE_DAYS)
    async with async_session() as db:
        rows = await db.execute(
            select(Payment.id)
            .where(Payment.status == "PENDING",
                   Payment.transaction_reference.is_not(None),
                   Payment.created_at >= oldest)
            .order_by(Payment.created_at.desc())
            .limit(BATCH_SIZE)
        )
        ids = [r[0] for r in rows]

    checked = 0
    for payment_id in ids:
        try:
            async with async_session() as db:
                payment = (await db.execute(
                    select(Payment)
                    .where(Payment.id == payment_id, Payment.status == "PENDING")
                    .with_for_update(skip_locked=True)
                )).scalar_one_or_none()
                if payment is None or not is_due(payment, now):
                    await db.rollback()
                    continue
                await PaymentService(db)._maybe_reconcile(payment, force=True)
                checked += 1
        except Exception as exc:  # noqa: BLE001 — un paiement en erreur ne bloque pas les autres
            logger.warning("Réconciliation payment_id=%s en échec: %s", payment_id, exc)
    return checked


async def reconcile_loop() -> None:
    while True:
        try:
            checked = await reconcile_cycle()
            if checked:
                logger.info("Réconciliation : %s paiement(s) vérifié(s)", checked)
        except asyncio.CancelledError:
            logger.info("Réconciliation arrêtée")
            return
        except Exception as exc:  # noqa: BLE001
            logger.error("Cycle de réconciliation en échec: %s", exc)
        await asyncio.sleep(settings.RECONCILE_LOOP_SECONDS)

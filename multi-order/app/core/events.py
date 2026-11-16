"""
Consumer RabbitMQ pour multi-order.

payment.completed → met payment_status=PAID (voir apply_payment_completed) et
enregistre l'étape « Paiement reçu » (PAID). La commande reste EN ATTENTE :
c'est la boutique qui la confirme (ou la refuse → remboursement) — décision du 2026-11-16.
"""
import asyncio
import json
import logging
from decimal import Decimal, InvalidOperation

from app.core.config import settings

logger = logging.getLogger("order.events")

_consumer_task: asyncio.Task | None = None


def payment_covers_order(
    amount: object, currency: object, order_total: Decimal, order_currency: str,
) -> bool:
    """Le paiement encaissé correspond-il exactement à la commande ?

    Defense-in-depth : payment-service tire déjà le montant de la commande, mais
    un payment.completed d'un montant/devise différent ne doit jamais confirmer
    une commande (paiement de 0,01 pour une commande de 500).
    """
    try:
        paid = Decimal(str(amount)).quantize(Decimal("0.01"))
    except (InvalidOperation, TypeError, ValueError):
        return False
    return (
        paid == Decimal(order_total).quantize(Decimal("0.01"))
        and str(currency or "").upper() == str(order_currency or "").upper()
    )


def apply_payment_completed(order, data: dict):
    """Applique un payment.completed à la commande (idempotent).

    Retourne l'OrderEvent à enregistrer, ou None. Le paiement est toujours
    reflété (payment_status=PAID) dès que le montant correspond, quel que soit
    l'état de la commande :
    - PENDING → reste PENDING, la boutique confirme (événement PAID) ;
    - CONFIRMED / SHIPPED / DELIVERED (paiement à la livraison réglé en ligne)
      → statut inchangé (événement PAID) ;
    - CANCELLED (payée après expiration ou annulation) → PAID + événement
      « remboursement requis ».
    """
    from app.db.models.order_event import OrderEvent
    from app.enums.order_event_type import OrderEventType
    from app.enums.order_status import OrderStatus

    order_id = data.get("order_id")
    if order.payment_status == "PAID":
        logger.info("payment.completed order_id=%s — déjà payée, ignoré", order_id)
        return None

    if not payment_covers_order(data.get("amount"), data.get("currency"), order.total, order.currency):
        # Montant/devise ≠ commande : ni PAID ni CONFIRMED — vérification manuelle.
        logger.error(
            "SECURITY payment_amount_mismatch order_id=%s paid=%s %s expected=%s %s — non marquée payée",
            order_id, data.get("amount"), data.get("currency"), order.total, order.currency,
        )
        return None

    order.payment_status = "PAID"
    # Paiement à la livraison : le mode est choisi sur le lien → on le mémorise
    # (facture, exports, statistiques) s'il n'était pas connu à la commande.
    method = (data.get("payment_method") or "").lower()
    current = getattr(order, "payment_method", None)
    current = current if isinstance(current, dict) else {}
    if method in ("mobile_money", "card") and not current.get("method"):
        extra = {"operator": data.get("operator")} if method == "mobile_money" else {"card_type": data.get("card_type")}
        order.payment_method = {**current, "method": method, **{k: v for k, v in extra.items() if v}}

    if order.status == OrderStatus.CANCELLED.value:
        logger.warning(
            "payment.completed APRES annulation order_id=%s (par %s) — remboursement manuel requis",
            order_id, order.cancelled_by,
        )
        return OrderEvent(
            order_id=str(order.id),
            event_type=OrderEventType.CANCELLED.value,
            triggered_by="payment-service",
            metadata_={
                "late_payment_after_cancellation": True,
                "cancelled_by": order.cancelled_by,
                "action": "refund_required",
                "order_status": "CANCELLED",
            },
        )

    logger.info("payment.completed order_id=%s status=%s — marquée payée", order_id, order.status)
    # Heure du paiement (facture, délai de confirmation de la boutique)
    return OrderEvent(
        order_id=str(order.id),
        event_type=OrderEventType.PAID.value,
        triggered_by="payment-service",
        metadata_={"payment_event": "payment.completed", "order_status": order.status},
    )


async def _consume_payment_events() -> None:
    """
    Consomme payment.completed depuis RabbitMQ.
    Reconnexion automatique toutes les 5s si RabbitMQ est indisponible.
    """
    if not settings.rabbitmq_url:
        logger.warning("RABBITMQ_URL non défini — consumer payment.completed désactivé")
        return

    while True:
        try:
            import aio_pika
            from app.db.database import AsyncSessionLocal
            from app.db.models.order import Order
            from sqlalchemy import select

            connection = await aio_pika.connect_robust(settings.rabbitmq_url)
            logger.info("Consumer payment.completed connecté à RabbitMQ")

            async with connection:
                channel = await connection.channel()
                await channel.set_qos(prefetch_count=10)

                exchange = await channel.declare_exchange(
                    "notifications",
                    aio_pika.ExchangeType.TOPIC,
                    durable=True,
                )
                queue = await channel.declare_queue(
                    "order_payment_completed",
                    durable=True,
                )
                await queue.bind(exchange, routing_key="payment.completed")

                async with queue.iterator() as messages:
                    async for message in messages:
                        async with message.process():
                            try:
                                data = json.loads(message.body)
                                order_id = data.get("order_id")
                                if not order_id:
                                    continue

                                async with AsyncSessionLocal() as db:
                                    result = await db.execute(
                                        select(Order).where(Order.id == str(order_id))
                                    )
                                    order = result.scalar_one_or_none()
                                    if order is None:
                                        logger.warning(
                                            "payment.completed order_id=%s introuvable", order_id
                                        )
                                        continue
                                    was_pending = order.status == "PENDING"
                                    event = apply_payment_completed(order, data)
                                    if event is not None:
                                        db.add(event)
                                    await db.commit()

                                    # Payée après annulation → remboursement accordé d'office
                                    if order.status == "CANCELLED" and order.payment_status == "PAID":
                                        try:
                                            from app.services.refund_service import RefundService
                                            await RefundService(db).ensure_cancellation_refund(order)
                                        except Exception as exc:
                                            await db.rollback()
                                            logger.error("remboursement auto non créé order_id=%s: %s", order_id, exc)

                                    # PAY_NOW : la boutique n'est prévenue qu'une fois payée
                                    # (elle doit alors confirmer ou refuser la commande).
                                    if (
                                        was_pending
                                        and order.status == "PENDING"
                                        and order.payment_status == "PAID"
                                        and order.payment_timing == "PAY_NOW"
                                    ):
                                        try:
                                            from app.services.order_service import OrderService
                                            await OrderService(db).notify_paid_order_to_tenant(order_id)
                                        except Exception as exc:
                                            logger.warning(
                                                "notification boutique échouée order_id=%s: %s", order_id, exc
                                            )

                            except Exception as exc:
                                logger.error(
                                    "Erreur traitement payment.completed: %s", exc
                                )

        except asyncio.CancelledError:
            logger.info("Consumer payment.completed arrêté")
            return
        except Exception as exc:
            logger.warning(
                "Consumer payment.completed déconnecté: %s — reconnexion dans 5s", exc
            )
            await asyncio.sleep(5)


def start_consumer() -> None:
    global _consumer_task
    _consumer_task = asyncio.create_task(_consume_payment_events())
    logger.info("Consumer payment.completed démarré")


async def stop_consumer() -> None:
    global _consumer_task
    if _consumer_task and not _consumer_task.done():
        _consumer_task.cancel()
        try:
            await _consumer_task
        except asyncio.CancelledError:
            pass
    logger.info("Consumer payment.completed arrêté")

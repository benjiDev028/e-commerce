"""
Consumer RabbitMQ pour multi-order.

payment.completed → met payment_status=PAID et auto-confirme la commande
(PENDING → CONFIRMED). L'argent est reçu (mobile money/lien) : aucun intérêt à
laisser la commande en attente d'une confirmation manuelle de l'owner (F6).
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
            from app.db.models.order_event import OrderEvent
            from app.enums.order_event_type import OrderEventType
            from app.enums.order_status import OrderStatus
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

                                    if order.status != OrderStatus.PENDING.value:
                                        # Fix LOW #4 : paiement reçu APRÈS l'expiration.
                                        # La commande a été CANCELLED par le worker
                                        # d'expiration (cancelled_by="system:order-expiry"),
                                        # qui a restauré le stock ; l'argent, lui, est bien
                                        # capté. On reflète la réalité (payment_status PAID),
                                        # on pose un événement d'audit et on alerte : un
                                        # remboursement manuel est requis — au lieu
                                        # d'ignorer le paiement en silence.
                                        if (
                                            order.status == OrderStatus.CANCELLED.value
                                            and order.cancelled_by == "system:order-expiry"
                                            and order.payment_status != "PAID"  # idempotence redelivery
                                        ):
                                            order.payment_status = "PAID"
                                            db.add(OrderEvent(
                                                order_id=str(order.id),
                                                event_type=OrderEventType.CANCELLED.value,
                                                triggered_by="payment-service",
                                                metadata_={
                                                    "late_payment_after_expiry": True,
                                                    "action": "refund_required",
                                                    "previous_payment_status": "EXPIRED",
                                                    "order_status": "CANCELLED",
                                                },
                                            ))
                                            await db.commit()
                                            logger.warning(
                                                "payment.completed APRES expiration order_id=%s — "
                                                "commande CANCELLED, remboursement manuel requis",
                                                order_id,
                                            )
                                        else:
                                            logger.info(
                                                "payment.completed order_id=%s status=%s — ignoré (déjà traité)",
                                                order_id, order.status,
                                            )
                                        continue

                                    if not payment_covers_order(
                                        data.get("amount"), data.get("currency"),
                                        order.total, order.currency,
                                    ):
                                        # Montant/devise ≠ commande : on ne marque ni
                                        # PAID ni CONFIRMED — vérification manuelle.
                                        logger.error(
                                            "SECURITY payment_amount_mismatch order_id=%s "
                                            "paid=%s %s expected=%s %s — commande NON confirmée",
                                            order_id, data.get("amount"), data.get("currency"),
                                            order.total, order.currency,
                                        )
                                        continue

                                    order.payment_status = "PAID"
                                    # Auto-confirmation (F6) : le paiement est reçu,
                                    # la commande passe PENDING → CONFIRMED. L'OrderEvent
                                    # CONFIRMED est posé juste en dessous.
                                    order.status = OrderStatus.CONFIRMED.value
                                    db.add(OrderEvent(
                                        order_id=str(order.id),
                                        event_type=OrderEventType.CONFIRMED.value,
                                        triggered_by="payment-service",
                                        metadata_={"payment_event": "payment.completed"},
                                    ))
                                    await db.commit()
                                    logger.info(
                                        "Paiement confirmé order_id=%s — commande auto-confirmée",
                                        order_id,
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

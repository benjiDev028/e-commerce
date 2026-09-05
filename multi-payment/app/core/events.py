"""
Events RabbitMQ pour multi-payment.

Publisher : publie payment.completed / payment.failed / payment.expired
Consumers :
  - order.delivered → marque les paiements PAY_ON_DELIVERY comme PAID
  - payment.completed → alimente la finance (PlatformTransaction + solde tenant)
"""
import asyncio
import json
from typing import TYPE_CHECKING

from app.core.config import settings
from app.core.logging import get_logger

if TYPE_CHECKING:
    from app.services.payment_service import PaymentService

logger = get_logger("events")

_consumer_task: asyncio.Task | None = None
_finance_consumer_task: asyncio.Task | None = None
_publisher_connection = None


# ─── Publisher ───────────────────────────────────────────────────────────────

async def _get_publisher_connection():
    """Retourne une connexion RabbitMQ réutilisable pour le publisher."""
    global _publisher_connection
    import aio_pika

    if _publisher_connection is None or _publisher_connection.is_closed:
        _publisher_connection = await aio_pika.connect_robust(settings.RABBITMQ_URL)
    return _publisher_connection


async def publish_notification_request(payload: dict) -> None:
    """
    Publie un NotificationRequest sur l'exchange notification.events
    (routing key notification.requested) pour que le service notification l'envoie.
    """
    if not settings.RABBITMQ_URL:
        logger.warning("RABBITMQ_URL non défini — notification non publiée")
        return

    try:
        import aio_pika

        connection = await _get_publisher_connection()
        channel = await connection.channel()
        exchange = await channel.declare_exchange(
            settings.NOTIFICATION_EXCHANGE,
            aio_pika.ExchangeType.TOPIC,
            durable=True,
        )
        body = json.dumps(payload).encode()
        await exchange.publish(
            aio_pika.Message(
                body=body,
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                headers={"x-attempt": 1},
            ),
            routing_key=settings.NOTIFICATION_ROUTING_KEY,
        )
        logger.info("NotificationRequest publié template_key=%s", payload.get("template_key"))

    except Exception as e:
        logger.warning("Impossible de publier la notification: %s", e)
        global _publisher_connection
        _publisher_connection = None


async def publish_event(event_type: str, payload: dict) -> None:
    """Publie un event JSON sur l'exchange 'notifications' de RabbitMQ."""
    if not settings.RABBITMQ_URL:
        logger.warning(f"RABBITMQ_URL non défini — event {event_type} non publié")
        return

    try:
        import aio_pika

        connection = await _get_publisher_connection()
        channel = await connection.channel()
        exchange = await channel.declare_exchange(
            "notifications",
            aio_pika.ExchangeType.TOPIC,
            durable=True,
        )
        body = json.dumps({"event_type": event_type, **payload}).encode()
        await exchange.publish(
            aio_pika.Message(
                body=body,
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
            ),
            routing_key=event_type,
        )
        logger.info(f"Event publié event_type={event_type}")

    except Exception as e:
        logger.warning(f"Impossible de publier l'event {event_type}: {e}")
        # Réinitialise la connexion pour forcer un reconnect au prochain appel
        global _publisher_connection
        _publisher_connection = None


# ─── Consumer ────────────────────────────────────────────────────────────────

async def _consume_order_events() -> None:
    """
    Consomme les events order.delivered depuis RabbitMQ.
    Pour les paiements PAY_ON_DELIVERY, marque automatiquement PAID à la livraison.
    Reconnexion automatique toutes les 5s si RabbitMQ est indisponible.
    """
    if not settings.RABBITMQ_URL:
        logger.warning("RABBITMQ_URL non défini — consumer order.delivered désactivé")
        return

    while True:
        try:
            import aio_pika
            from sqlalchemy.ext.asyncio import AsyncSession
            from app.db.database import async_session
            from app.services.payment_service import PaymentService

            connection = await aio_pika.connect_robust(settings.RABBITMQ_URL)
            logger.info("Consumer order.delivered connecté à RabbitMQ")

            async with connection:
                channel = await connection.channel()
                await channel.set_qos(prefetch_count=10)

                exchange = await channel.declare_exchange(
                    "notifications",
                    aio_pika.ExchangeType.TOPIC,
                    durable=True,
                )

                queue = await channel.declare_queue(
                    "payment_order_delivered",
                    durable=True,
                )
                await queue.bind(exchange, routing_key="order.delivered")

                async with queue.iterator() as messages:
                    async for message in messages:
                        async with message.process():
                            try:
                                data = json.loads(message.body)
                                await _handle_order_delivered(data, async_session, PaymentService)
                            except Exception as e:
                                logger.error(f"Erreur traitement message order.delivered: {e}")

        except asyncio.CancelledError:
            logger.info("Consumer order.delivered arrêté")
            return
        except Exception as e:
            logger.warning(f"Consumer order.delivered déconnecté: {e} — reconnexion dans 5s")
            await asyncio.sleep(5)


async def _handle_order_delivered(
    data: dict,
    session_factory,
    service_cls,
) -> None:
    """
    Quand une commande PAY_ON_DELIVERY est livrée :
    - Marque le paiement comme PAID (collecte cash présumée)
    - Publie payment.completed
    """
    order_id = data.get("order_id") or data.get("payload", {}).get("order_id")
    if not order_id:
        logger.warning(f"order.delivered sans order_id: {data}")
        return

    async with session_factory() as db:
        service = service_cls(db)
        payment = await service.repository.get_by_order_id(str(order_id))
        if not payment:
            logger.info(f"Aucun paiement trouvé pour order_id={order_id} — ignoré")
            return

        if payment.payment_timing != "PAY_ON_DELIVERY":
            return

        if payment.status in ("PAID", "FAILED", "EXPIRED"):
            return

        await service.repository.update_status(payment, "PAID")
        logger.info(f"Paiement PAY_ON_DELIVERY marqué PAID order_id={order_id}")

        await publish_event(
            "payment.completed",
            {
                "order_id": str(order_id),
                "payment_id": str(payment.id),
                "amount": str(payment.amount),
                "currency": payment.currency,
            },
        )


# ─── Consumer finance: payment.completed ─────────────────────────────────────
# Self-consume : multi-payment publie payment.completed (mobile money confirmé,
# PAY_ON_DELIVERY livré, webhook APPROVED) et alimente sa propre comptabilité.
# Le tenant_id n'est pas dans le payload → résolu depuis le Payment (source de
# vérité), pas depuis le message (IDOR C1).

async def _consume_payment_completed_events() -> None:
    """
    Consomme payment.completed depuis RabbitMQ pour tenir PlatformTransaction
    et TenantBalance à jour. Idempotent côté service (fix #4).
    Reconnexion automatique toutes les 5s si RabbitMQ est indisponible.
    """
    if not settings.RABBITMQ_URL:
        logger.warning("RABBITMQ_URL non défini — consumer finance désactivé")
        return

    while True:
        try:
            import aio_pika
            from sqlalchemy import select
            from app.db.database import async_session
            from app.db.models.payment import Payment
            from app.services.finance_service import FinanceService

            connection = await aio_pika.connect_robust(settings.RABBITMQ_URL)
            logger.info("Consumer finance (payment.completed) connecté à RabbitMQ")

            async with connection:
                channel = await connection.channel()
                await channel.set_qos(prefetch_count=10)

                exchange = await channel.declare_exchange(
                    "notifications",
                    aio_pika.ExchangeType.TOPIC,
                    durable=True,
                )
                queue = await channel.declare_queue(
                    "finance_payment_completed",
                    durable=True,
                )
                await queue.bind(exchange, routing_key="payment.completed")

                async with queue.iterator() as messages:
                    async for message in messages:
                        async with message.process():
                            try:
                                data = json.loads(message.body)
                                payment_id = data.get("payment_id")
                                if not payment_id:
                                    logger.warning(
                                        "payment.completed sans payment_id: %s", data
                                    )
                                    continue

                                async with async_session() as db:
                                    result = await db.execute(
                                        select(Payment).where(Payment.id == str(payment_id))
                                    )
                                    payment = result.scalar_one_or_none()
                                    if payment is None:
                                        logger.warning(
                                            "payment.completed payment_id=%s introuvable",
                                            payment_id,
                                        )
                                        continue

                                    service = FinanceService(db)
                                    await service.handle_payment_completed(
                                        payment_id=str(payment.id),
                                        order_id=str(payment.order_id),
                                        tenant_id=payment.tenant_id,
                                        gross_amount=payment.amount,
                                        currency=payment.currency,
                                    )
                            except Exception as exc:
                                logger.error(
                                    "Erreur traitement payment.completed (finance): %s", exc
                                )

        except asyncio.CancelledError:
            logger.info("Consumer finance arrêté")
            return
        except Exception as e:
            logger.warning(f"Consumer finance déconnecté: {e} — reconnexion dans 5s")
            await asyncio.sleep(5)


# ─── Lifecycle ───────────────────────────────────────────────────────────────

def start_consumer() -> None:
    global _consumer_task, _finance_consumer_task
    _consumer_task = asyncio.create_task(_consume_order_events())
    _finance_consumer_task = asyncio.create_task(_consume_payment_completed_events())
    logger.info("Consumers order.delivered + finance démarrés")


async def stop_consumer() -> None:
    global _consumer_task, _finance_consumer_task
    for task in (_consumer_task, _finance_consumer_task):
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
    logger.info("Consumer order.delivered arrêté")

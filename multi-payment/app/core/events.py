"""
Events RabbitMQ pour multi-payment.

Publisher : publie payment.completed / payment.failed / payment.expired
Consumer : payment.completed → alimente la finance (PlatformTransaction + solde tenant)
Tâche de fond : règlement des boutiques (voir services/settlement_service.py)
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
_reconcile_task: asyncio.Task | None = None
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


# ─── Règlement des boutiques (sondage) ───────────────────────────────────────
# Order ne publie pas order.delivered sur RabbitMQ : l'ancien consumer ne
# recevait rien. Le règlement interroge l'état des commandes à intervalle fixe.

async def _settlement_loop() -> None:
    from app.db.database import async_session
    from app.services.settlement_service import SettlementService

    while True:
        try:
            async with async_session() as db:
                await SettlementService(db).run_cycle()
        except asyncio.CancelledError:
            logger.info("Règlement arrêté")
            return
        except Exception as e:
            logger.error(f"Cycle de règlement en échec: {e}")
        await asyncio.sleep(settings.SETTLEMENT_INTERVAL_SECONDS)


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
                                        fees=(payment.metadata_ or {}).get("fees"),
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
    from app.services.reconcile_worker import reconcile_loop

    global _consumer_task, _finance_consumer_task, _reconcile_task
    _consumer_task = asyncio.create_task(_settlement_loop())
    _finance_consumer_task = asyncio.create_task(_consume_payment_completed_events())
    _reconcile_task = asyncio.create_task(reconcile_loop())
    logger.info("Règlement + consumer finance + réconciliation démarrés")


async def stop_consumer() -> None:
    global _consumer_task, _finance_consumer_task, _reconcile_task
    for task in (_consumer_task, _finance_consumer_task, _reconcile_task):
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
    logger.info("Règlement + consumer finance arrêtés")

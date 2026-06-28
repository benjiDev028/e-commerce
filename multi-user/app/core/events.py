"""
Publie des événements vers RabbitMQ pour le service de notification.
Gracieux : si RabbitMQ est indisponible, l'erreur est loggée sans crasher.
"""
import json
from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("events")


async def publish_event(event_type: str, payload: dict) -> None:
    """Publie un event JSON sur l'exchange 'notifications' de RabbitMQ."""
    if not settings.RABBITMQ_URL:
        logger.warning(f"RABBITMQ_URL non défini — event {event_type} non publié")
        return

    try:
        import aio_pika

        connection = await aio_pika.connect_robust(settings.RABBITMQ_URL)
        async with connection:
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
        # Ne jamais faire crasher la requête principale à cause d'un event
        logger.warning(f"Impossible de publier l'event {event_type}: {e}")

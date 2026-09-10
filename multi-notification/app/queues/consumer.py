import asyncio
import json
import signal

import aio_pika
from pydantic import ValidationError

from app.core.config import settings
from app.core.logging import configure_logging, logger
from app.db.database import AsyncSessionLocal
from app.db.schemas.notification import NotificationRequest
from app.enums.notification import NotificationStatus
from app.queues.broker import NotificationBroker
from app.services.notification_service import NotificationService


async def handle_message(message: aio_pika.IncomingMessage, broker: NotificationBroker) -> None:
    attempt = int((message.headers or {}).get("x-attempt", 1))
    try:
        payload = json.loads(message.body.decode("utf-8"))
        payload.pop("dead_letter_error", None)
        request = NotificationRequest.model_validate(payload)
    except (json.JSONDecodeError, ValidationError) as exc:
        logger.exception("invalid notification message, sending to DLQ")
        fallback = NotificationRequest(
            event_type="invalid.notification.message",
            template_key="invalid",
            channels=[],
            recipients={},
            metadata={"raw_error": str(exc)},
        )
        await broker.publish_dead_letter(fallback, attempt, str(exc))
        await message.ack()
        return

    try:
        async with AsyncSessionLocal() as db:
            service = NotificationService(db)
            status = await service.process(request, attempt, force=message.redelivered)
    except Exception as exc:
        # Erreur infra inattendue (DB, etc.) : on ne laisse pas le message tomber
        # silencieusement — retry via la retry queue, puis DLQ au max d'essais.
        logger.exception("unexpected error processing notification event_id=%s", request.event_id)
        await _retry_or_dead_letter(broker, request, attempt, error=f"unexpected error: {exc}")
        await message.ack()
        return

    if status == NotificationStatus.SENT:
        await message.ack()
        return

    await _retry_or_dead_letter(broker, request, attempt)
    await message.ack()


async def _retry_or_dead_letter(
    broker: NotificationBroker,
    request: NotificationRequest,
    attempt: int,
    *,
    error: str | None = None,
) -> None:
    next_attempt = attempt + 1
    if next_attempt <= settings.max_delivery_attempts:
        logger.warning(
            "notification failed event_id=%s scheduling retry %s/%s%s",
            request.event_id,
            next_attempt,
            settings.max_delivery_attempts,
            f" error={error}" if error else "",
        )
        await broker.publish_retry(request, next_attempt)
        return

    logger.error("notification failed permanently event_id=%s", request.event_id)
    await broker.publish_dead_letter(request, attempt, error or "max delivery attempts reached")


async def consume() -> None:
    configure_logging()
    broker = NotificationBroker()
    await broker.connect()
    assert broker.channel is not None
    queue = await broker.channel.get_queue(settings.rabbitmq_queue)

    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGTERM, signal.SIGINT):
        loop.add_signal_handler(sig, stop_event.set)

    await queue.consume(lambda message: handle_message(message, broker))
    logger.info("notification worker consuming queue=%s", settings.rabbitmq_queue)
    await stop_event.wait()
    await broker.close()


def main() -> None:
    asyncio.run(consume())


if __name__ == "__main__":
    main()

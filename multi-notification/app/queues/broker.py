import json
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import aio_pika
from aio_pika import DeliveryMode, ExchangeType, Message
from aio_pika.abc import AbstractChannel, AbstractExchange, AbstractRobustConnection

from app.core.config import settings
from app.db.schemas.notification import NotificationRequest


class NotificationBroker:
    def __init__(self) -> None:
        self.connection: AbstractRobustConnection | None = None
        self.channel: AbstractChannel | None = None
        self.exchange: AbstractExchange | None = None
        self.retry_exchange: AbstractExchange | None = None
        self.dlx_exchange: AbstractExchange | None = None

    async def connect(self) -> None:
        self.connection = await aio_pika.connect_robust(settings.rabbitmq_url)
        self.channel = await self.connection.channel()
        await self.channel.set_qos(prefetch_count=settings.rabbitmq_prefetch_count)
        self.exchange = await self.channel.declare_exchange(
            settings.rabbitmq_exchange,
            ExchangeType.TOPIC,
            durable=True,
        )
        self.retry_exchange = await self.channel.declare_exchange(
            settings.rabbitmq_retry_exchange,
            ExchangeType.DIRECT,
            durable=True,
        )
        self.dlx_exchange = await self.channel.declare_exchange(
            settings.rabbitmq_dlx_exchange,
            ExchangeType.TOPIC,
            durable=True,
        )

        queue = await self.channel.declare_queue(
            settings.rabbitmq_queue,
            durable=True,
        )
        await queue.bind(self.exchange, routing_key=settings.rabbitmq_routing_key)

        retry_queue = await self.channel.declare_queue(
            settings.rabbitmq_retry_queue,
            durable=True,
            arguments={
                "x-message-ttl": settings.retry_delay_ms,
                "x-dead-letter-exchange": settings.rabbitmq_exchange,
                "x-dead-letter-routing-key": settings.rabbitmq_routing_key,
            },
        )
        await retry_queue.bind(self.retry_exchange, routing_key=settings.rabbitmq_routing_key)

        dlq = await self.channel.declare_queue(settings.rabbitmq_dlq, durable=True)
        await dlq.bind(self.dlx_exchange, routing_key=settings.rabbitmq_routing_key)

    async def close(self) -> None:
        if self.connection:
            await self.connection.close()

    async def publish(self, request: NotificationRequest, attempt: int = 1) -> None:
        if not self.exchange:
            raise RuntimeError("RabbitMQ broker is not connected")
        payload = request.model_dump(mode="json")
        await self.exchange.publish(
            _message(payload, attempt),
            routing_key=settings.rabbitmq_routing_key,
        )

    async def publish_retry(self, request: NotificationRequest, attempt: int) -> None:
        if not self.retry_exchange:
            raise RuntimeError("RabbitMQ broker is not connected")
        payload = request.model_dump(mode="json")
        await self.retry_exchange.publish(
            _message(payload, attempt),
            routing_key=settings.rabbitmq_routing_key,
        )

    async def publish_dead_letter(self, request: NotificationRequest, attempt: int, error: str) -> None:
        if not self.dlx_exchange:
            raise RuntimeError("RabbitMQ broker is not connected")
        payload = request.model_dump(mode="json")
        payload["dead_letter_error"] = error
        await self.dlx_exchange.publish(
            _message(payload, attempt),
            routing_key=settings.rabbitmq_routing_key,
        )


def _message(payload: dict, attempt: int) -> Message:
    return Message(
        body=json.dumps(payload).encode("utf-8"),
        content_type="application/json",
        delivery_mode=DeliveryMode.PERSISTENT,
        headers={"x-attempt": attempt},
    )


@asynccontextmanager
async def connected_broker() -> AsyncIterator[NotificationBroker]:
    broker = NotificationBroker()
    await broker.connect()
    try:
        yield broker
    finally:
        await broker.close()

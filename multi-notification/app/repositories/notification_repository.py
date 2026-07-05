from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models.notification import Notification, NotificationDelivery
from app.db.schemas.notification import NotificationRequest
from app.enums.notification import NotificationStatus


class NotificationRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_event_id(self, event_id: str) -> Notification | None:
        result = await self.db.execute(
            select(Notification)
            .where(Notification.event_id == event_id)
            .options(selectinload(Notification.deliveries))
        )
        return result.scalar_one_or_none()

    async def get_by_id(self, notification_id: str) -> Notification | None:
        result = await self.db.execute(
            select(Notification)
            .where(Notification.id == notification_id)
            .options(selectinload(Notification.deliveries))
        )
        return result.scalar_one_or_none()

    async def create_or_get(self, request: NotificationRequest, locale: str) -> Notification:
        existing = await self.get_by_event_id(request.event_id)
        if existing:
            return existing

        notification = Notification(
            event_id=request.event_id,
            event_type=request.event_type,
            template_key=request.template_key,
            locale=locale,
            channels=[channel.value for channel in request.channels],
            recipients={channel.value: recipients for channel, recipients in request.recipients.items()},
            variables=request.variables,
            metadata_=request.metadata,
            status=NotificationStatus.PENDING.value,
            attempts=0,
        )
        self.db.add(notification)
        await self.db.flush()

        for channel in request.channels:
            for recipient in request.recipients[channel]:
                self.db.add(
                    NotificationDelivery(
                        notification_id=notification.id,
                        channel=channel.value,
                        recipient=recipient,
                        provider="pending",
                        status=NotificationStatus.PENDING.value,
                    )
                )
        await self.db.flush()
        await self.db.refresh(notification, attribute_names=["deliveries"])
        return notification

    async def mark_processing(self, notification: Notification, attempt: int) -> None:
        notification.status = NotificationStatus.PROCESSING.value
        notification.attempts = attempt
        notification.updated_at = _utcnow()
        await self.db.flush()

    async def mark_sent(self, notification: Notification) -> None:
        notification.status = NotificationStatus.SENT.value
        notification.last_error = None
        notification.sent_at = _utcnow()
        notification.updated_at = _utcnow()
        await self.db.flush()

    async def mark_partial(self, notification: Notification, error: str) -> None:
        notification.status = NotificationStatus.PARTIAL.value
        notification.last_error = error
        notification.updated_at = _utcnow()
        await self.db.flush()

    async def mark_failed(self, notification: Notification, error: str) -> None:
        notification.status = NotificationStatus.FAILED.value
        notification.last_error = error
        notification.updated_at = _utcnow()
        await self.db.flush()

    async def mark_delivery_sent(
        self,
        delivery: NotificationDelivery,
        provider: str,
        provider_message_id: str | None,
        attempt: int,
    ) -> None:
        delivery.provider = provider
        delivery.provider_message_id = provider_message_id
        delivery.status = NotificationStatus.SENT.value
        delivery.attempts = attempt
        delivery.last_error = None
        delivery.sent_at = _utcnow()
        delivery.updated_at = _utcnow()
        await self.db.flush()

    async def mark_delivery_failed(
        self,
        delivery: NotificationDelivery,
        provider: str,
        error: str,
        attempt: int,
    ) -> None:
        delivery.provider = provider
        delivery.status = NotificationStatus.FAILED.value
        delivery.attempts = attempt
        delivery.last_error = error
        delivery.updated_at = _utcnow()
        await self.db.flush()


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)

from datetime import datetime, timezone

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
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

    async def create_or_get(
        self,
        request: NotificationRequest,
        locale: str,
        *,
        status: str = NotificationStatus.PENDING.value,
        last_error: str | None = None,
    ) -> Notification:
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
            status=status,
            attempts=0,
            last_error=last_error,
        )
        self.db.add(notification)
        try:
            await self.db.flush()
        except IntegrityError:
            # Un autre process (API ou worker) a deja insere le meme event_id
            # entre notre SELECT et notre INSERT : rollback et relecture.
            await self.db.rollback()
            existing = await self.get_by_event_id(request.event_id)
            if existing:
                return existing
            raise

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

    async def claim_processing(
        self,
        notification: Notification,
        attempt: int,
        *,
        force: bool = False,
    ) -> bool:
        """Transition atomique PENDING/PARTIAL/FAILED -> PROCESSING.

        Retourne True si ce process detient le droit de traiter les livraisons.
        Retourne False si une autre instance traite deja la notification (status
        PROCESSING) ou si elle a deja ete marquee SENT — dans ce cas il ne faut
        pas renvoyer de message. Avec force=True (redelivery apres crash d'un
        worker), un PROCESSING stale peut etre re-claimé, mais jamais un SENT.
        """
        conditions = [Notification.status != NotificationStatus.SENT.value]
        if not force:
            conditions.append(Notification.status != NotificationStatus.PROCESSING.value)

        result = await self.db.execute(
            update(Notification)
            .where(Notification.event_id == notification.event_id, *conditions)
            .values(
                status=NotificationStatus.PROCESSING.value,
                attempts=attempt,
                updated_at=_utcnow(),
            )
        )
        return result.rowcount == 1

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

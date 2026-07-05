from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import logger
from app.db.models.notification import Notification
from app.db.schemas.notification import NotificationRequest
from app.enums.notification import NotificationChannel, NotificationStatus
from app.providers.base import DeliveryMessage
from app.providers.factory import get_provider
from app.repositories.notification_repository import NotificationRepository
from app.services.template_renderer import TemplateRenderer


class NotificationService:
    def __init__(
        self,
        db: AsyncSession,
        renderer: TemplateRenderer | None = None,
    ):
        self.db = db
        self.repository = NotificationRepository(db)
        self.renderer = renderer or TemplateRenderer()

    async def create_tracking_record(self, request: NotificationRequest) -> Notification:
        locale = request.locale or settings.default_locale
        notification = await self.repository.create_or_get(request, locale)
        await self.db.commit()
        return notification

    async def process(self, request: NotificationRequest, attempt: int) -> NotificationStatus:
        locale = request.locale or settings.default_locale
        notification = await self.repository.create_or_get(request, locale)

        if notification.status == NotificationStatus.SENT.value:
            logger.info("notification already sent event_id=%s", request.event_id)
            return NotificationStatus.SENT

        await self.repository.mark_processing(notification, attempt)
        await self.db.commit()

        failures: list[str] = []
        sent_count = len(
            [delivery for delivery in notification.deliveries if delivery.status == NotificationStatus.SENT.value]
        )

        for delivery in notification.deliveries:
            if delivery.status == NotificationStatus.SENT.value:
                continue

            channel = NotificationChannel(delivery.channel)
            provider = get_provider(channel)

            try:
                subject, text, html = self.renderer.render_channel(
                    channel,
                    request.template_key,
                    locale,
                    request.variables,
                )
                result = await provider.send(
                    DeliveryMessage(
                        channel=channel,
                        recipient=delivery.recipient,
                        subject=subject,
                        text=text,
                        html=html,
                    )
                )
                await self.repository.mark_delivery_sent(
                    delivery,
                    result.provider,
                    result.message_id,
                    attempt,
                )
                sent_count += 1
            except Exception as exc:
                error = str(exc)
                failures.append(f"{delivery.channel}:{delivery.recipient}: {error}")
                await self.repository.mark_delivery_failed(delivery, provider.name, error, attempt)
                logger.exception(
                    "notification delivery failed event_id=%s channel=%s recipient=%s",
                    request.event_id,
                    delivery.channel,
                    delivery.recipient,
                )

        if not failures:
            await self.repository.mark_sent(notification)
            await self.db.commit()
            return NotificationStatus.SENT

        error_message = "; ".join(failures)
        if sent_count > 0:
            await self.repository.mark_partial(notification, error_message)
            await self.db.commit()
            return NotificationStatus.PARTIAL

        await self.repository.mark_failed(notification, error_message)
        await self.db.commit()
        return NotificationStatus.FAILED

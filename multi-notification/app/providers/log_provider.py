from app.core.logging import logger
from app.enums.notification import NotificationChannel
from app.providers.base import DeliveryMessage, DeliveryResult


class LogProvider:
    def __init__(self, channel: NotificationChannel):
        self.channel = channel
        self.name = f"log_{channel.value}"

    async def send(self, message: DeliveryMessage) -> DeliveryResult:
        logger.info(
            "notification logged provider=%s recipient=%s subject=%s text=%s",
            self.name,
            message.recipient,
            message.subject,
            message.text,
        )
        return DeliveryResult(provider=self.name)

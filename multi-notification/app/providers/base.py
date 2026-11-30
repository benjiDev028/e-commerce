from dataclasses import dataclass
from typing import Protocol

from app.enums.notification import NotificationChannel


@dataclass(frozen=True)
class DeliveryMessage:
    channel: NotificationChannel
    recipient: str
    subject: str | None
    text: str
    html: str | None = None
    reply_to: str | None = None   # où arrivent les réponses (support@, vendeurs@…)


@dataclass(frozen=True)
class DeliveryResult:
    provider: str
    message_id: str | None = None
    raw_response: dict | None = None


class NotificationProvider(Protocol):
    name: str
    channel: NotificationChannel

    async def send(self, message: DeliveryMessage) -> DeliveryResult:
        ...

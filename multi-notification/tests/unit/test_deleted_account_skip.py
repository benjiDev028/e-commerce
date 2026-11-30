import pytest

from app.enums.notification import NotificationChannel
from app.providers.base import DeliveryMessage
from app.providers.smtp_provider import SmtpEmailProvider


@pytest.mark.asyncio
async def test_no_email_to_deleted_account():
    msg = DeliveryMessage(channel=NotificationChannel.EMAIL, recipient="supprime-abc@deleted.zariha.com",
                          subject="x", text="x")
    result = await SmtpEmailProvider().send(msg)
    assert result.raw_response == {"skipped": "deleted_account"}

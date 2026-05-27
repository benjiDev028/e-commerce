from app.core.config import settings
from app.enums.notification import NotificationChannel
from app.providers.africastalking_sms_provider import AfricasTalkingSmsProvider
from app.providers.base import NotificationProvider
from app.providers.log_provider import LogProvider
from app.providers.smtp_provider import SmtpEmailProvider


def get_provider(channel: NotificationChannel) -> NotificationProvider:
    if channel == NotificationChannel.EMAIL:
        if settings.email_provider == "smtp":
            return SmtpEmailProvider()
        return LogProvider(channel)

    if channel == NotificationChannel.SMS:
        if settings.sms_provider == "africastalking":
            return AfricasTalkingSmsProvider()
        return LogProvider(channel)

    raise ValueError(f"Unsupported notification channel: {channel}")

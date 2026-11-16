import smtplib
from email.message import EmailMessage

import anyio

from app.core.config import settings
from app.enums.notification import NotificationChannel
from app.providers.base import DeliveryMessage, DeliveryResult

# Adresses des comptes supprimés (voir multi-user app/core/account_deletion.py)
DELETED_ACCOUNT_DOMAIN = "deleted.zariha.com"


class SmtpEmailProvider:
    name = "smtp"
    channel = NotificationChannel.EMAIL

    async def send(self, message: DeliveryMessage) -> DeliveryResult:
        if message.recipient.lower().endswith("@" + DELETED_ACCOUNT_DOMAIN):
            # Compte supprimé (anonymisé) : jamais d'e-mail
            return DeliveryResult(provider=self.name, raw_response={"skipped": "deleted_account"})
        await anyio.to_thread.run_sync(self._send_sync, message)
        return DeliveryResult(provider=self.name)

    def _send_sync(self, message: DeliveryMessage) -> None:
        if not settings.smtp_host:
            raise RuntimeError("SMTP_HOST is required when EMAIL_PROVIDER=smtp")

        recipient, subject = message.recipient, message.subject or ""
        if settings.email_redirect_to:
            # QA : le vrai destinataire est seulement indiqué dans l'objet
            recipient, subject = settings.email_redirect_to, f"[QA → {message.recipient}] {subject}"

        email = EmailMessage()
        email["From"] = f"{settings.smtp_from_name} <{settings.smtp_from_email}>"
        email["To"] = recipient
        email["Subject"] = subject
        if message.reply_to:
            email["Reply-To"] = message.reply_to
        email.set_content(message.text)
        if message.html:
            email.add_alternative(message.html, subtype="html")

        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=settings.smtp_timeout_seconds) as client:
            if settings.smtp_use_tls:
                client.starttls()
            if settings.smtp_username and settings.smtp_password:
                client.login(settings.smtp_username, settings.smtp_password)
            client.send_message(email)

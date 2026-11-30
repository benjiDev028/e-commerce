"""QA : redirection de tous les e-mails vers une seule adresse."""
from unittest.mock import MagicMock

import pytest

from app.core.config import settings
from app.enums.notification import NotificationChannel
from app.providers import smtp_provider
from app.providers.base import DeliveryMessage

MSG = DeliveryMessage(channel=NotificationChannel.EMAIL, recipient="client@example.com",
                      subject="Commande confirmée", text="Bonjour")


def _send(monkeypatch, redirect):
    sent = []
    client = MagicMock()
    client.__enter__.return_value = client
    client.send_message.side_effect = sent.append
    monkeypatch.setattr(smtp_provider.smtplib, "SMTP", lambda *a, **k: client)
    monkeypatch.setattr(settings, "smtp_host", "smtp.test")
    monkeypatch.setattr(settings, "email_redirect_to", redirect)
    smtp_provider.SmtpEmailProvider()._send_sync(MSG)
    return sent[0]


def test_production_sends_to_real_recipient(monkeypatch):
    email = _send(monkeypatch, "")
    assert email["To"] == "client@example.com" and email["Subject"] == "Commande confirmée"


def test_qa_redirects_every_email(monkeypatch):
    email = _send(monkeypatch, "qa@example.com")
    assert email["To"] == "qa@example.com"
    assert email["Subject"] == "[QA → client@example.com] Commande confirmée"

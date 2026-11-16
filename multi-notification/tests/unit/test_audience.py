"""Chaque public a son adresse de réponse et son contact en bas de l'e-mail."""
from pathlib import Path

import pytest

from app.core import audience
from app.services.template_renderer import TemplateRenderer

TEMPLATES = Path(__file__).resolve().parents[2] / "app" / "templates"


@pytest.fixture
def addresses(monkeypatch):
    s = audience.settings
    monkeypatch.setattr(s, "support_email", "support@zariha.com")
    monkeypatch.setattr(s, "seller_support_email", "vendeurs@zariha.com")
    monkeypatch.setattr(s, "admin_email", "admin@zariha.com")


@pytest.mark.parametrize("key, expected", [
    ("order_created", "support@zariha.com"),
    ("payment_confirmed", "support@zariha.com"),
    ("refund_approved", "support@zariha.com"),
    ("tenant_order_received", "vendeurs@zariha.com"),
    ("shop_application_approved", "vendeurs@zariha.com"),
    ("payment_link_owner", "vendeurs@zariha.com"),
    ("admin_duplicate_charge", "admin@zariha.com"),
    ("admin_alert", "admin@zariha.com"),
])
def test_contact_by_audience(addresses, key, expected):
    assert audience.contact_email(key) == expected


def test_missing_addresses_fall_back_to_support(monkeypatch):
    monkeypatch.setattr(audience.settings, "support_email", "support@zariha.com")
    monkeypatch.setattr(audience.settings, "seller_support_email", "")
    monkeypatch.setattr(audience.settings, "admin_email", "")
    assert audience.contact_email("tenant_created") == "support@zariha.com"
    assert audience.contact_email("admin_alert") == "support@zariha.com"


def test_seller_email_footer_shows_seller_address(addresses):
    r = TemplateRenderer(template_dir=TEMPLATES, default_locale="fr")
    _, _, html = r.render_email("tenant_order_received", "fr", {"order_number": "AB12", "tenant_name": "X"})
    assert "vendeurs@zariha.com" in html and "support@zariha.com" not in html


def test_smtp_sets_reply_to(monkeypatch):
    from app.enums.notification import NotificationChannel
    from app.providers import smtp_provider
    from app.providers.base import DeliveryMessage

    sent = {}

    class FakeSMTP:
        def __init__(self, *a, **k): pass
        def __enter__(self): return self
        def __exit__(self, *a): return False
        def starttls(self): pass
        def login(self, *a): pass
        def send_message(self, msg): sent["msg"] = msg

    monkeypatch.setattr(smtp_provider.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(smtp_provider.settings, "smtp_host", "smtp.test")
    monkeypatch.setattr(smtp_provider.settings, "email_redirect_to", "")
    smtp_provider.SmtpEmailProvider()._send_sync(DeliveryMessage(
        channel=NotificationChannel.EMAIL, recipient="a@b.c", subject="S", text="T",
        reply_to="vendeurs@zariha.com"))
    assert sent["msg"]["Reply-To"] == "vendeurs@zariha.com"

"""Rend chaque email (fr) avec des données réalistes : rien ne doit manquer."""
import re
from pathlib import Path

import pytest

from app.services.template_renderer import TemplateRenderer

TEMPLATES = Path(__file__).resolve().parents[2] / "app" / "templates"
KEYS = sorted({p.name.split(".")[0] for p in (TEMPLATES / "fr").glob("*.email.subject.mustache")})

ITEM = {
    "product_name": "Sac en cuir artisanal", "qty": 2, "unit_price": "45.00", "line_total": "90.00",
    "image_url": "https://example.com/sac.jpg", "has_image": True,
    "variant_options": [{"name": "Couleur", "value": "Cognac"}], "has_variant_options": True,
}

SAMPLE = {
    "order_id": "570223e6-05ea-44a9-85cd-82be6c05c6df", "order_number": "52DD41B6",
    "customer_name": "Marie", "first_name": "Marie", "customer_email": "marie@example.com",
    "owner_name": "Jean Mukendi", "tenant_name": "Atelier du Nord", "shop_name": "Atelier du Nord",
    "status": "SHIPPED", "status_label": "expédiée", "total": "135.00", "currency": "USD",
    "amount": "135.00", "operator": "M-Pesa", "items": [ITEM], "has_items": True,
    "delivery_method_label": "Livraison à domicile", "delivery_summary": "12 av. de la Paix, Kinshasa",
    "has_delivery_summary": True, "has_shop_contact": True, "has_shop_email": True, "has_shop_phone": True,
    "shop_contact_email": "contact@atelier.cd", "shop_contact_phone": "+243 81 234 5678",
    "cancellation_reason": "Paiement non reçu", "payment_link": "https://zariha.cd/paiement/abc",
    "expires_days": 7, "application_id": 42, "admin_notes": "Pièce d'identité illisible",
    "tenant_id": 5, "is_active": True, "is_suspended": False, "is_deleted": False,
    "email": "marie@example.com", "code": "A1B2C3D4", "expires_in_minutes": 15,
    "role": "owner", "is_owner": True, "is_admin": False,
    "reason_label": "Produit abîmé", "refund_message": "Le sac est arrivé déchiré.",
    "refund_amount": "135.00", "refund_note": "Remboursement total accordé", "refund_reference": "MP-883421",
    "is_cash": False, "expires_on": "21/11/2026", "method": "Mobile Money", "customer_contact": "+243810000111", "provider_ref": "MP-800", "admin_link": "https://zariha.cd/admin/finances",
    "title": "Nouvelle candidature vendeur", "intro": "Une boutique attend votre décision.",
    "rows": [{"label": "Boutique", "value": "Atelier du Nord"}], "action_label": "Examiner", "admin_path": "/admin/tenants", "hours": 24,
}


@pytest.fixture(scope="module")
def renderer():
    return TemplateRenderer(template_dir=TEMPLATES, default_locale="fr")


def test_all_templates_found():
    assert len(KEYS) >= 21


@pytest.mark.parametrize("key", KEYS)
def test_email_renders_completely(renderer, key):
    subject, text, html = renderer.render_email(key, "fr", SAMPLE)

    assert subject.strip() and "\n" not in subject.strip()
    for part in (subject, text, html):
        assert "{{" not in part and "}}" not in part
        assert "Multi" not in part           # ancienne marque
        assert "570223e6-05ea" not in part   # jamais l'UUID, toujours le code court
    assert "Zariha" in html and "Zariha" in text
    assert "<!doctype html>" in html and "</html>" in html  # mise en page commune incluse
    assert "© " in html


@pytest.mark.parametrize("key", KEYS)
def test_links_point_to_site(renderer, key, monkeypatch):
    monkeypatch.setattr("app.core.config.settings.site_url", "https://zariha.cd/")
    _, _, html = renderer.render_email(key, "fr", SAMPLE)
    for href in re.findall(r'href="([^"]+)"', html):
        if href.startswith("https://fonts.googleapis.com") or href.startswith("mailto:"):
            continue
        assert href.startswith("https://zariha.cd") or href == SAMPLE["payment_link"], href


def test_card_payment_hides_empty_operator(renderer):
    _, text, html = renderer.render_email("payment_confirmed", "fr", {**SAMPLE, "operator": ""})
    assert "Mobile Money" not in html


def test_role_label_is_human(renderer):
    _, _, html = renderer.render_email("user_role_changed", "fr", SAMPLE)
    assert "Vendeur" in html and ">owner<" not in html


def test_tracking_link_opens_order_with_invoice(renderer):
    """Lien de suivi : code + email encodé (un « + » ne doit pas devenir une espace)."""
    data = {**SAMPLE, "customer_email": "marie+test@example.com"}
    _, text, html = renderer.render_email("payment_confirmed", "fr", data)
    assert "/orders/track?code=52DD41B6&amp;email=marie%2Btest%40example.com" in html
    assert "/orders/track?code=52DD41B6&email=marie%2Btest%40example.com" in text
    assert "facture" in html

"""Facture PDF : contenu réaliste, montants au format français, PDF valide."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace as N

import pytest

from app.core.tenant_client import TenantInvoiceProfile
from app.services.invoice_service import ASSETS, build_invoice_html, money

T0 = datetime(2026, 10, 4, 16, 30, tzinfo=timezone.utc)


def _order(items=1, **over):
    data = dict(
        id="o1", order_code="52DD41B6", tenant_id=5, tenant_name_snapshot="Atelier du Nord", user_id=None,
        customer_snapshot={"first_name": "Marie", "last_name": "Kabila", "email": "marie@example.com"},
        delivery_method="HOME", address_snapshot={"street": "Avenue de la Paix", "city": "Kinshasa"},
        pickup_snapshot=None, subtotal=Decimal("1234.50"), delivery_fee=Decimal("0"), total=Decimal("1234.50"),
        currency="USD", payment_method={"method": "mobile_money", "operator": "mpesa"}, payment_timing="PAY_NOW",
        payment_status="PAID", created_at=T0,
        items=[N(product_id=f"p{i}", title_snapshot=f"Article <{i}>", qty=1, unit_price_snapshot=Decimal("10"),
                 line_total=Decimal("10"), selected_attributes={"Taille": "M"}) for i in range(items)],
        events=[N(event_type="CONFIRMED", triggered_by="payment-service", created_at=T0 + timedelta(minutes=2))],
    )
    data.update(over)
    return N(**data)


INVOICE = N(number="FA-2026-000042", issued_at=T0)
SELLER = TenantInvoiceProfile(tenant_id=5, name="Atelier du Nord", rccm_number="CD/KIN/RCCM/24-B-01234")


def test_money_french_format():
    assert money(Decimal("1234.5"), "USD") == "1 234,50 USD"
    assert money(0, "USD") == "0,00 USD"


def test_invoice_contains_legal_and_payment_details():
    html = build_invoice_html(_order(), INVOICE, SELLER)
    for expected in ("FA-2026-000042", "#52DD41B6", "RCCM : CD/KIN/RCCM/24-B-01234", "Marie Kabila",
                     "Mobile Money (M-Pesa)", "1 234,50 USD", "Offerts", "Reste à payer",
                     "au nom et pour le compte de <strong>Atelier du Nord</strong>", "4 octobre 2026"):
        assert expected in html, expected
    assert "Article &lt;0&gt;" in html  # échappement HTML des données


def test_cash_on_delivery_label():
    order = _order(payment_timing="PAY_ON_DELIVERY", payment_method=None,
                   events=[N(event_type="DELIVERED", triggered_by=None, created_at=T0 + timedelta(days=2))])
    html = build_invoice_html(order, INVOICE, None)
    assert "Espèces à la livraison" in html and "6 octobre 2026" in html
    assert "Atelier du Nord" in html  # nom figé dans la commande si le profil est indisponible


def test_long_invoice_renders_multipage_pdf():
    from weasyprint import HTML

    document = HTML(string=build_invoice_html(_order(items=45), INVOICE, SELLER), base_url=str(ASSETS)).render()
    assert len(document.pages) >= 2  # 45 articles : la facture continue sur une 2e page
    assert document.write_pdf().startswith(b"%PDF-")


def test_invoice_shows_included_service_fee():
    html = build_invoice_html(_order(service_fee_amount=Decimal("2.57")), INVOICE, SELLER)
    assert "dont frais de service (paiement et plateforme)" in html and money(Decimal("2.57"), "USD") in html
    # Commande sans frais client : pas de ligne
    assert "frais de service" not in build_invoice_html(_order(), INVOICE, SELLER)

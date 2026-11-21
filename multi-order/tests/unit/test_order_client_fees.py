"""Frais client figés sur la commande : order vérifie que le détail envoyé par cart
correspond exactement aux prix (règle pricing.py)."""
import uuid
from decimal import Decimal as D

import pytest
from pydantic import ValidationError

from app.db.schemas.order import OrderCreateRequest


def _payload(**over):
    data = dict(
        tenant_id=1, tenant_name="Boutique", currency="USD", delivery_method="HOME",
        address_snapshot={"city": "Kinshasa"},
        subtotal=D("47.57"),
        seller_subtotal=D("45.00"), service_fee_amount=D("2.57"),
        maishapay_fee_amount=D("1.66"), zariha_fee_amount=D("0.91"),
        maishapay_fee_pct=D("3.5"), zariha_fee_pct=D("2"), fee_schedule_id=4,
        items_snapshot=[
            dict(product_id=uuid.uuid4(), title_snapshot="T-shirt", unit_price_snapshot=D("21.14"),
                 seller_unit_price=D("20.00"), qty=2, subtotal=D("42.28")),
            dict(product_id=uuid.uuid4(), title_snapshot="Casquette", unit_price_snapshot=D("5.29"),
                 seller_unit_price=D("5.00"), qty=1, subtotal=D("5.29")),
        ],
    )
    data.update(over)
    return data


def test_valid_fee_breakdown_accepted():
    order = OrderCreateRequest(**_payload())
    assert order.total == D("47.57")                     # le client paie les prix affichés
    assert order.seller_subtotal == D("45.00")
    assert order.service_fee_amount == D("2.57")
    assert order.maishapay_fee_amount + order.zariha_fee_amount == D("2.57")


def test_tampered_client_price_refused():
    p = _payload()
    p["items_snapshot"][0].update(unit_price_snapshot=D("20.00"), subtotal=D("40.00"))
    p["subtotal"] = D("45.29")
    with pytest.raises(ValidationError, match="Prix client incohérent"):
        OrderCreateRequest(**p)


def test_wrong_seller_subtotal_refused():
    with pytest.raises(ValidationError, match="seller_subtotal"):
        OrderCreateRequest(**_payload(seller_subtotal=D("44.00")))


def test_fee_split_must_add_up():
    with pytest.raises(ValidationError, match="maishapay_fee_amount"):
        OrderCreateRequest(**_payload(maishapay_fee_amount=D("2.00")))


def test_missing_seller_price_refused():
    p = _payload()
    p["items_snapshot"][1]["seller_unit_price"] = None
    with pytest.raises(ValidationError, match="Prix vendeur manquant"):
        OrderCreateRequest(**p)


def test_order_without_fees_still_accepted():
    # Ancien format (création sans frais client) : rien n'est exigé.
    p = _payload()
    for key in ("seller_subtotal", "service_fee_amount", "maishapay_fee_amount", "zariha_fee_amount",
                "maishapay_fee_pct", "zariha_fee_pct", "fee_schedule_id"):
        p.pop(key)
    for item in p["items_snapshot"]:
        item.pop("seller_unit_price")
    order = OrderCreateRequest(**p)
    assert order.seller_subtotal is None and order.total == D("47.57")

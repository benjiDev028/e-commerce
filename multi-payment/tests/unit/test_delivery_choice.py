"""Paiement à la livraison : le client choisit Mobile Money ou carte sur le lien."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.db.schemas.payment import DeliveryPaymentChoice, PaymentInitiateRequest
from app.services import payment_service as ps
from app.services.providers import PENDING, ProviderResult

OWNER = "11111111-1111-1111-1111-111111111111"


def _snapshot(currency="USD"):
    return {"order_id": str(uuid4()), "order_code": "AB12CD34", "user_id": OWNER, "tenant_id": 7,
            "total": Decimal("50.00"), "currency": currency, "status": "PENDING", "payment_status": "UNPAID"}


def _creating_service(monkeypatch, currency="USD"):
    monkeypatch.setattr(ps, "fetch_order_payment_snapshot", AsyncMock(return_value=_snapshot(currency)))
    svc = ps.PaymentService.__new__(ps.PaymentService)
    svc.db = Mock(commit=AsyncMock(), rollback=AsyncMock())
    svc.repository = Mock(get_by_order_id=AsyncMock(return_value=None),
                          create=AsyncMock(side_effect=lambda p: p), add_event=AsyncMock())
    svc._prepare_delivery = AsyncMock()
    return svc


@pytest.mark.asyncio
async def test_delivery_without_method_is_undecided(monkeypatch):
    svc = _creating_service(monkeypatch)
    data = PaymentInitiateRequest(order_id=uuid4(), payment_timing="PAY_ON_DELIVERY", phone_number="+33 6 12 34 56 78")
    payment = await svc.initiate_payment(data, actor={"user_id": OWNER, "role": "customer"})
    assert payment.payment_method == "UNDECIDED" and payment.phone_number == "+33612345678"


@pytest.mark.asyncio
async def test_pay_now_requires_a_method(monkeypatch):
    svc = _creating_service(monkeypatch)
    with pytest.raises(HTTPException) as exc:
        await svc.initiate_payment(PaymentInitiateRequest(order_id=uuid4(), payment_timing="PAY_NOW"),
                                   actor={"user_id": OWNER, "role": "customer"})
    assert exc.value.status_code == 422


@pytest.mark.asyncio
async def test_undecided_rejects_unpayable_currency(monkeypatch):
    svc = _creating_service(monkeypatch, currency="CAD")
    with pytest.raises(HTTPException) as exc:
        await svc.initiate_payment(PaymentInitiateRequest(order_id=uuid4()), actor={"user_id": OWNER, "role": "customer"})
    assert "CAD" in exc.value.detail


def test_card_accepts_international_phone_mobile_money_does_not():
    assert PaymentInitiateRequest(order_id=uuid4(), payment_method="CARD", phone_number="+33612345678").phone_number == "+33612345678"
    with pytest.raises(ValidationError, match="mobile RDC"):
        PaymentInitiateRequest(order_id=uuid4(), payment_method="MOBILE_MONEY", phone_number="+33612345678")
    with pytest.raises(ValidationError):
        DeliveryPaymentChoice(payment_method="MOBILE_MONEY", phone_number="+33612345678", operator="mpesa")


def _link_payment(**over):
    data = dict(id="p1", order_id="o1", payment_timing="PAY_ON_DELIVERY", payment_method="UNDECIDED",
                status="UNPAID", amount=Decimal("50.00"), currency="USD", order_code="AB12CD34",
                phone_number="+33612345678", operator=None, transaction_reference="pay-p1",
                provider_reference=None, payment_page_url=None, raw_response=None, raw_request=None,
                payment_link_expires_at=datetime.now(timezone.utc) + timedelta(days=3),
                metadata_={"customer_name": "Jean Dupont", "customer_email": "j@d.cd"})
    data.update(over)
    return SimpleNamespace(**data)


def _link_service(payment):
    svc = ps.PaymentService.__new__(ps.PaymentService)
    svc.db = MagicMock(commit=AsyncMock())
    svc.repository = MagicMock(get_by_payment_link_token=AsyncMock(return_value=payment), lock=AsyncMock(side_effect=lambda p: p),
                               save=AsyncMock(), add_event=AsyncMock())
    svc.card = MagicMock(initiate=AsyncMock(return_value=ProviderResult(
        status=PENDING, provider_reference="mp-1", payment_page_url="https://pay/1")))
    svc.mobile_money = MagicMock(initiate=AsyncMock(return_value=ProviderResult(status=PENDING)))
    return svc


@pytest.mark.asyncio
async def test_link_card_choice_creates_page_with_chosen_network():
    payment = _link_payment()
    svc = _link_service(payment)
    res = await svc.initiate_delivery_payment("tok", DeliveryPaymentChoice(payment_method="CARD", card_type="amex"))
    assert res == {"status": PENDING, "payment_method": "CARD", "payment_page_url": "https://pay/1"}
    kwargs = svc.card.initiate.await_args.kwargs
    assert kwargs["card_type"] == "amex" and kwargs["customer_phone_number"] == "+33612345678"
    assert payment.payment_method == "CARD"


@pytest.mark.asyncio
async def test_link_mobile_money_choice_pushes_to_given_number():
    payment = _link_payment()
    svc = _link_service(payment)
    res = await svc.initiate_delivery_payment(
        "tok", DeliveryPaymentChoice(payment_method="MOBILE_MONEY", phone_number="0812345678", operator="mpesa"))
    assert res["status"] == PENDING
    assert svc.mobile_money.initiate.await_args.kwargs["phone"] == "+243812345678"
    assert payment.payment_method == "MOBILE_MONEY"


@pytest.mark.asyncio
async def test_link_mobile_money_needs_drc_number():
    svc = _link_service(_link_payment())  # numéro de la commande : +33
    with pytest.raises(HTTPException) as exc:
        await svc.initiate_delivery_payment("tok", DeliveryPaymentChoice(payment_method="MOBILE_MONEY", operator="mpesa"))
    assert exc.value.status_code == 422
    svc.mobile_money.initiate.assert_not_called()


@pytest.mark.asyncio
async def test_undecided_link_without_choice_is_refused():
    svc = _link_service(_link_payment())
    with pytest.raises(HTTPException) as exc:
        await svc.initiate_delivery_payment("tok")
    assert exc.value.status_code == 422


@pytest.mark.asyncio
async def test_failed_link_payment_can_be_retried_with_another_method():
    payment = _link_payment(status="FAILED", payment_method="MOBILE_MONEY", operator="mpesa", phone_number="+243812345678")
    svc = _link_service(payment)
    res = await svc.initiate_delivery_payment("tok", DeliveryPaymentChoice(payment_method="CARD", card_type="visa"))
    assert res["payment_page_url"] == "https://pay/1" and payment.status == PENDING

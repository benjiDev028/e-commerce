"""Nouvelle tentative d'un paiement immédiat non abouti."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.db.schemas.payment import PaymentInitiateRequest, PaymentRetryRequest
from app.services import payment_service as mod
from app.services.payment_service import PaymentService
from app.services.providers import FAILED, PENDING, ProviderResult


def _payment(**over):
    data = dict(
        id="p1", order_id="o1", user_id=None, payment_timing="PAY_NOW", payment_method="CARD",
        status=FAILED, amount=Decimal("135.00"), currency="USD", order_code="52DD41B6",
        phone_number=None, operator=None, transaction_reference="pay-p1", provider_reference=None,
        payment_page_url=None, raw_response=None,
        metadata_={"customer_name": "Jean Dupont", "customer_email": "j@d.cd", "card_type": "mastercard"},
        created_at=datetime.now(timezone.utc) - timedelta(minutes=30),
    )
    data.update(over)
    return SimpleNamespace(**data)


def _service(monkeypatch, payment, order_status="PENDING"):
    svc = PaymentService.__new__(PaymentService)
    svc.db = MagicMock(commit=AsyncMock())
    svc.repository = MagicMock(
        get_by_id=AsyncMock(return_value=payment), lock=AsyncMock(side_effect=lambda p: p), save=AsyncMock(), add_event=AsyncMock(),
    )
    svc.card = MagicMock(initiate=AsyncMock(return_value=ProviderResult(
        status=PENDING, provider_reference="mp-2", payment_page_url="https://pay/2",
    )))
    svc.mobile_money = MagicMock(initiate=AsyncMock(return_value=ProviderResult(status=PENDING)))
    svc._maybe_reconcile = AsyncMock()
    monkeypatch.setattr(mod, "fetch_order_payment_snapshot", AsyncMock(return_value={"status": order_status}))
    return svc


@pytest.mark.asyncio
async def test_failed_card_payment_gets_new_reference_and_page(monkeypatch):
    payment = _payment()
    svc = _service(monkeypatch, payment)

    out = await svc.retry_payment("p1", PaymentRetryRequest(), None)

    assert out == {"status": PENDING, "payment_page_url": "https://pay/2"}
    kwargs = svc.card.initiate.await_args.kwargs
    assert kwargs["transaction_reference"] == "pay-p1-2"   # nouvelle référence MaishaPay
    assert kwargs["card_type"] == "mastercard"
    assert "return_url" not in kwargs                    # MaishaPay ne le prévoit pas
    assert payment.metadata_["txn_attempt"] == 3
    svc.db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_mobile_money_retry_can_change_number(monkeypatch):
    payment = _payment(payment_method="MOBILE_MONEY", phone_number="+243810000001", operator="mpesa")
    svc = _service(monkeypatch, payment)

    await svc.retry_payment("p1", PaymentRetryRequest(phone_number="+243990000002", operator="airtel"), None)

    kwargs = svc.mobile_money.initiate.await_args.kwargs
    assert (kwargs["phone"], kwargs["operator"]) == ("+243990000002", "airtel")


@pytest.mark.asyncio
async def test_recent_pending_attempt_is_not_relaunched(monkeypatch):
    payment = _payment(status=PENDING, payment_method="MOBILE_MONEY", phone_number="+243810000111",
                       operator="mpesa",
                       metadata_={"last_attempt_at": datetime.now(timezone.utc).isoformat()})
    svc = _service(monkeypatch, payment)
    svc.mobile_money.verify = AsyncMock(return_value=ProviderResult(status=PENDING))

    with pytest.raises(HTTPException) as exc:
        await svc.retry_payment("p1", PaymentRetryRequest(), None)

    assert exc.value.status_code == 409
    assert "111" in exc.value.detail                         # numéro de la demande active
    svc.mobile_money.verify.assert_awaited_once_with("pay-p1")  # statut réel vérifié d'abord
    svc.mobile_money.initiate.assert_not_awaited()


@pytest.mark.asyncio
async def test_cancelled_order_cannot_be_paid(monkeypatch):
    svc = _service(monkeypatch, _payment(), order_status="CANCELLED")
    with pytest.raises(HTTPException) as exc:
        await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_other_user_cannot_retry(monkeypatch):
    svc = _service(monkeypatch, _payment(user_id="u-owner"))
    with pytest.raises(HTTPException) as exc:
        await svc.retry_payment("p1", PaymentRetryRequest(), {"user_id": "u-other", "role": "customer"})
    assert exc.value.status_code == 403


def test_card_data_rejected_by_api():
    with pytest.raises(ValueError):
        PaymentInitiateRequest(order_id="00000000-0000-4000-8000-000000000000",
                               payment_method="CARD", card_number="4111111111111111")

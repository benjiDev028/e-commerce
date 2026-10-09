"""Règles de la doc MaishaPay et historique des références de paiement."""
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.services import payment_service as ps
from app.services.payment_rules import check_payment_rules
from app.services.providers.base import FAILED, PAID, PENDING, ProviderResult
from app.services.providers.card import _CARD_TYPE_MAP


# ─── Règles avant l'appel MaishaPay ──────────────────────────────────────────

def _check(**over):
    args = dict(method="MOBILE_MONEY", currency="USD", amount=Decimal("10"), phone="+243812345678", operator="mpesa")
    args.update(over)
    check_payment_rules(**args)


@pytest.mark.parametrize("over", [
    {}, {"currency": "CDF", "amount": Decimal("100")}, {"amount": Decimal("0.5")},
    {"method": "CARD", "operator": None}, {"method": "CARD", "currency": "EUR"},
])
def test_valid_payments(over):
    _check(**over)


@pytest.mark.parametrize("over, message", [
    ({"currency": "EUR"}, "CDF"),                                # mobile money : CDF / USD seulement
    ({"amount": Decimal("0.49")}, "minimum 0.5 USD"),
    ({"currency": "CDF", "amount": Decimal("99")}, "minimum 100 CDF"),
    ({"phone": None}, "Numéro Mobile Money requis"),
    ({"operator": None}, "opérateur"),
    ({"method": "CARD", "currency": "CDF"}, "USD"),               # carte : USD / EUR seulement
    ({"method": "CARD", "phone": None}, "téléphone requis"),
])
def test_refused_payments(over, message):
    with pytest.raises(HTTPException) as exc:
        _check(**over)
    assert exc.value.status_code == 422 and message in exc.value.detail


def test_american_express_supported():
    assert _CARD_TYPE_MAP["amex"] == "AMERICAN EXPRESS"


# ─── Historique des références (nouvelle tentative) ──────────────────────────

def test_previous_reference_remembered():
    payment = SimpleNamespace(transaction_reference="pay-1", provider_reference="777")
    meta = {}
    ps._remember_reference(payment, meta)
    assert meta["previous_references"] == [{"ref": "pay-1", "provider_ref": "777"}]


def _service(payment, our_ref, lookup):
    svc = ps.PaymentService.__new__(ps.PaymentService)
    svc.db = MagicMock(commit=AsyncMock())
    svc.repository = MagicMock(find_by_any_reference=AsyncMock(return_value=(payment, our_ref)))
    svc.mobile_money = MagicMock(verify=AsyncMock(side_effect=lambda ref: lookup[ref]))
    svc.card = svc.mobile_money
    svc._confirm_payment = AsyncMock()
    svc._fail_payment = AsyncMock()
    return svc


def _payment(status="PENDING"):
    return SimpleNamespace(id="p1", order_id="o1", status=status, transaction_reference="pay-1-2", payment_method="MOBILE_MONEY",
                           provider_reference="900", raw_response=None,
                           metadata_={"previous_references": [{"ref": "pay-1", "provider_ref": "800"}]})


@pytest.mark.asyncio
async def test_late_success_on_previous_attempt_confirms_payment():
    # Le client a relancé (pay-1-2) puis validé le PIN de la 1re tentative (pay-1)
    payment = _payment()
    svc = _service(payment, "pay-1", {"pay-1": ProviderResult(status=PAID, provider_reference="800")})
    await svc.handle_mobile_money_callback({"originatingTransactionId": "pay-1", "transactionStatus": "SUCCESS"})
    svc.mobile_money.verify.assert_awaited_once_with("pay-1")
    svc._confirm_payment.assert_awaited_once_with(payment, "800")


@pytest.mark.asyncio
async def test_late_success_confirms_even_after_failure():
    payment = _payment(status="FAILED")
    svc = _service(payment, "pay-1", {"pay-1": ProviderResult(status=PAID, provider_reference="800")})
    await svc.handle_mobile_money_callback({"originatingTransactionId": "pay-1"})
    svc._confirm_payment.assert_awaited_once()


@pytest.mark.asyncio
async def test_failed_previous_attempt_does_not_fail_current():
    payment = _payment()
    svc = _service(payment, "pay-1", {"pay-1": ProviderResult(status=FAILED)})
    await svc.handle_mobile_money_callback({"originatingTransactionId": "pay-1", "transactionStatus": "FAILED"})
    svc._fail_payment.assert_not_awaited()
    svc._confirm_payment.assert_not_awaited()


@pytest.mark.asyncio
async def test_failed_current_attempt_fails_payment():
    payment = _payment()
    svc = _service(payment, "pay-1-2", {"pay-1-2": ProviderResult(status=FAILED)})
    await svc.handle_mobile_money_callback({"originatingTransactionId": "pay-1-2", "transactionStatus": "FAILED"})
    svc._fail_payment.assert_awaited_once()


@pytest.mark.asyncio
async def test_card_callback_returns_payment_for_redirect():
    payment = _payment()
    svc = _service(payment, "pay-1-2", {"pay-1-2": ProviderResult(status=PENDING)})
    assert await svc.handle_card_callback({"status": "400", "description": "CANCELED",
                                           "transactionRefId": "pay-1-2"}) is payment


@pytest.mark.asyncio
async def test_reconcile_finds_success_on_previous_attempt():
    payment = _payment()
    svc = _service(payment, None, {"pay-1-2": ProviderResult(status=PENDING),
                                   "pay-1": ProviderResult(status=PAID, provider_reference="800")})
    svc.repository.save = AsyncMock()
    await svc._maybe_reconcile(payment, force=True)
    svc._confirm_payment.assert_awaited_once_with(payment, "800")

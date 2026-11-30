"""Montants envoyés à MaishaPay et contrôle du montant renvoyé par le lookup."""
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services.payment_service import PaymentService
from app.services.providers import FAILED, PAID, PENDING, ProviderResult
from app.services.providers.base import format_amount, lookup_amount


@pytest.mark.parametrize("amount,currency,expected", [
    (Decimal("135.1"), "USD", "135.10"),
    (Decimal("0.00001"), "USD", "0.00"),
    (Decimal("2500"), "CDF", "2500"),
    (Decimal("2500.5"), "cdf", "2501"),
    ("12", "USD", "12.00"),
])
def test_format_amount(amount, currency, expected):
    assert format_amount(amount, currency) == expected


def test_lookup_amount_reads_known_shapes():
    assert lookup_amount({"order": {"amount": "10.00", "currency": "usd"}}) == (Decimal("10.00"), "USD")
    assert lookup_amount({"amount": 2500, "currency": "CDF"}) == (Decimal("2500"), "CDF")
    assert lookup_amount({"order": {"cost": {"amount": "5", "currency": "USD"}}}) == (Decimal("5"), "USD")
    assert lookup_amount({"transactionStatus": "SUCCESS"}) == (None, None)
    assert lookup_amount({"amount": "n/a"}) == (None, None)


def _svc(result):
    svc = PaymentService.__new__(PaymentService)
    provider = MagicMock(verify=AsyncMock(return_value=result))
    payment = SimpleNamespace(amount=Decimal("135.00"), currency="USD", order_id="o1", metadata_={})
    return svc, provider, payment


@pytest.mark.asyncio
async def test_lookup_without_amount_is_refused():
    """MaishaPay renvoie toujours montant + devise : sans eux, pas de PAID."""
    svc, provider, payment = _svc(ProviderResult(status=PAID))
    assert (await svc._verify(provider, "ref", payment)).status == PENDING


@pytest.mark.asyncio
async def test_lookup_matching_amount_is_accepted():
    svc, provider, payment = _svc(ProviderResult(status=PAID, amount=Decimal("135"), currency="USD"))
    assert (await svc._verify(provider, "ref", payment)).status == PAID


@pytest.mark.asyncio
@pytest.mark.parametrize("amount,currency", [(Decimal("1"), "USD"), (Decimal("135"), "CDF")])
async def test_lookup_wrong_amount_or_currency_is_refused(amount, currency):
    svc, provider, payment = _svc(ProviderResult(status=PAID, amount=amount, currency=currency))
    assert (await svc._verify(provider, "ref", payment)).status == PENDING
    assert payment.metadata_["amount_mismatch"]["ref"] == "ref"


@pytest.mark.asyncio
async def test_failed_lookup_untouched():
    svc, provider, payment = _svc(ProviderResult(status=FAILED, amount=Decimal("1"), currency="USD"))
    assert (await svc._verify(provider, "ref", payment)).status == FAILED

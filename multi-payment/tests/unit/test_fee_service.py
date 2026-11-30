"""Grille des frais client : jamais de changement rétroactif, annulation d'un
changement programmé seulement, aperçu vendeur."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.services.fee_service import FeeScheduleCreate, FeeService
from app.services.payment_service import order_fees


def _db(get_result=None):
    db = MagicMock()
    db.commit = AsyncMock()
    db.refresh = AsyncMock()
    db.delete = AsyncMock()
    db.get = AsyncMock(return_value=get_result)
    return db


@pytest.mark.asyncio
async def test_schedule_in_the_past_refused():
    svc = FeeService(_db())
    past = datetime.now(timezone.utc) - timedelta(days=1)
    with pytest.raises(HTTPException) as exc:
        await svc.schedule(FeeScheduleCreate(maishapay_pct=Decimal("3.5"), zariha_pct=Decimal("2"),
                                             effective_from=past), "admin-1")
    assert exc.value.status_code == 422


def test_schedule_requires_timezone_and_valid_rates():
    with pytest.raises(ValidationError):
        FeeScheduleCreate(maishapay_pct=Decimal("3.5"), zariha_pct=Decimal("2"),
                          effective_from=datetime(2030, 1, 1))
    with pytest.raises(ValidationError):
        FeeScheduleCreate(maishapay_pct=Decimal("25"), zariha_pct=Decimal("2"))
    with pytest.raises(ValidationError):
        FeeScheduleCreate(maishapay_pct=Decimal("3.5"), zariha_pct=Decimal("-1"))


@pytest.mark.asyncio
async def test_cancel_only_future_change():
    active = SimpleNamespace(effective_from=datetime.now(timezone.utc) - timedelta(hours=1))
    with pytest.raises(HTTPException) as exc:
        await FeeService(_db(active)).cancel(1, "admin-1")
    assert exc.value.status_code == 409

    future = SimpleNamespace(effective_from=datetime.now(timezone.utc) + timedelta(days=3))
    db = _db(future)
    await FeeService(db).cancel(2, "admin-1")
    db.delete.assert_awaited_once_with(future)


@pytest.mark.asyncio
async def test_preview_for_seller_form():
    svc = FeeService(_db(SimpleNamespace(platform_commission_pct=Decimal("8.00"))))
    svc.current = AsyncMock(return_value=SimpleNamespace(maishapay_pct=Decimal("3.5"), zariha_pct=Decimal("2")))
    p = await svc.preview(Decimal("20"))
    assert (p.client_price, p.service_fee) == (Decimal("21.14"), Decimal("1.14"))
    assert (p.commission_amount, p.seller_receives) == (Decimal("1.60"), Decimal("18.40"))


def test_payment_keeps_order_fee_snapshot():
    assert order_fees({"total": Decimal("21.14")}) is None   # commande de l'ancien modèle
    fees = order_fees({"seller_subtotal": "20.00", "service_fee_amount": "1.14",
                       "maishapay_fee_pct": "3.50", "zariha_fee_pct": "2.00", "fee_schedule_id": 4})
    assert fees == {"seller_subtotal": "20.00", "service_fee": "1.14", "maishapay_pct": "3.50",
                    "zariha_pct": "2.00", "fee_schedule_id": 4}


@pytest.mark.asyncio
async def test_preview_can_simulate_new_rates():
    svc = FeeService(_db(SimpleNamespace(platform_commission_pct=Decimal("0"))))
    svc.current = AsyncMock(return_value=SimpleNamespace(maishapay_pct=Decimal("3.5"), zariha_pct=Decimal("0")))
    p = await svc.preview(Decimal("20"), zariha_pct=Decimal("2"))
    assert (p.client_price, p.maishapay_pct, p.zariha_pct) == (Decimal("21.14"), Decimal("3.5"), Decimal("2"))

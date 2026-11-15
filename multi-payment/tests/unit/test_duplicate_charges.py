"""Double débit : deux tentatives du même paiement validées par le client."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.services import payment_service as ps
from app.services.duplicate_charge_service import DuplicateChargeService
from app.services.providers import FAILED, PAID, PENDING, ProviderResult
from app.services.settlement_service import SettlementService


def _paid_payment(**meta):
    return SimpleNamespace(
        id="p1", order_id="o1", order_code="AB12CD34", tenant_id=7, status="PAID",
        transaction_reference="pay-1-2", provider_reference="900", payment_method="MOBILE_MONEY",
        amount=Decimal("34.00"), currency="USD", phone_number="+243810000000", raw_response=None,
        paid_at=datetime.now(timezone.utc), metadata_={"paid_reference": "pay-1-2", **meta},
    )


def _service(payment, our_ref, lookup):
    svc = ps.PaymentService.__new__(ps.PaymentService)
    svc.db = MagicMock(commit=AsyncMock(), rollback=AsyncMock())
    svc.repository = MagicMock(find_by_any_reference=AsyncMock(return_value=(payment, our_ref)), lock=AsyncMock(side_effect=lambda p: p),
                               add_event=AsyncMock())
    verify = AsyncMock(side_effect=lambda ref: lookup[ref])
    svc.mobile_money = MagicMock(verify=verify)
    svc.card = MagicMock(verify=verify)
    svc._confirm_payment = AsyncMock()
    return svc


OK = ProviderResult(status=PAID, provider_reference="800", amount=Decimal("34"), currency="USD")


@pytest.mark.asyncio
async def test_callback_on_other_attempt_records_duplicate():
    payment = _paid_payment(previous_references=[{"ref": "pay-1", "provider_ref": "800"}])
    svc = _service(payment, "pay-1", {"pay-1": OK})

    await svc.handle_mobile_money_callback({"data": {"transactionReference": "pay-1", "status": "APPROVED"}})

    dup = payment.metadata_["duplicate_charges"]
    assert [d["ref"] for d in dup] == ["pay-1"] and dup[0]["amount"] == "34" and dup[0]["refunded_at"] is None
    svc._confirm_payment.assert_not_awaited()
    svc.repository.add_event.assert_awaited_once()


@pytest.mark.asyncio
async def test_repeated_callback_of_paid_attempt_is_not_a_duplicate():
    payment = _paid_payment()
    svc = _service(payment, "pay-1-2", {"pay-1-2": OK})

    await svc.handle_mobile_money_callback({"data": {"transactionReference": "pay-1-2"}})
    await svc.handle_card_callback({"transactionRefId": "pay-1-2"})

    assert "duplicate_charges" not in payment.metadata_
    svc.mobile_money.verify.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("result", [ProviderResult(status=FAILED), ProviderResult(status=PENDING)])
async def test_other_attempt_not_paid_is_ignored(result):
    payment = _paid_payment(previous_references=[{"ref": "pay-1"}])
    svc = _service(payment, "pay-1", {"pay-1": result})

    await svc.handle_card_callback({"transactionRefId": "pay-1"})

    assert "duplicate_charges" not in payment.metadata_


@pytest.mark.asyncio
async def test_duplicate_recorded_once():
    payment = _paid_payment(previous_references=[{"ref": "pay-1"}])
    svc = _service(payment, "pay-1", {"pay-1": OK})
    await svc.handle_mobile_money_callback({"data": {"transactionReference": "pay-1"}})
    await svc.handle_mobile_money_callback({"data": {"transactionReference": "pay-1"}})
    assert len(payment.metadata_["duplicate_charges"]) == 1


def test_other_references_excludes_paid_one():
    svc = ps.PaymentService.__new__(ps.PaymentService)
    payment = _paid_payment(paid_reference="pay-1", previous_references=[{"ref": "pay-1"}])
    assert svc.other_references(payment) == ["pay-1-2"]


# ─── Contrôle en arrière-plan (callback perdu) ───────────────────────────────

def _settlement(payment, lookup, monkeypatch):
    rows = MagicMock()
    rows.scalars.return_value.all.return_value = [payment]
    db = MagicMock(execute=AsyncMock(return_value=rows), commit=AsyncMock(), rollback=AsyncMock())
    verify = AsyncMock(side_effect=lambda ref: lookup[ref])
    monkeypatch.setattr(ps, "MobileMoneyCollector", lambda: MagicMock(verify=verify))
    monkeypatch.setattr(ps, "CardCollector", lambda: MagicMock(verify=verify))
    monkeypatch.setattr(ps.PaymentRepository, "add_event", AsyncMock())
    return SettlementService(db), verify


@pytest.mark.asyncio
async def test_sweep_finds_duplicate_and_keeps_watching(monkeypatch):
    payment = _paid_payment(previous_references=[{"ref": "pay-1"}])
    svc, _ = _settlement(payment, {"pay-1": OK}, monkeypatch)

    await svc.check_duplicate_charges()

    assert payment.metadata_["duplicate_charges"][0]["ref"] == "pay-1"
    assert not payment.metadata_.get("dup_check_done")      # fenêtre d'1 h pas finie


@pytest.mark.asyncio
async def test_sweep_stops_after_window(monkeypatch):
    payment = _paid_payment(previous_references=[{"ref": "pay-1"}])
    payment.paid_at = datetime.now(timezone.utc) - timedelta(hours=2)
    svc, _ = _settlement(payment, {"pay-1": ProviderResult(status=FAILED)}, monkeypatch)

    await svc.check_duplicate_charges()

    assert payment.metadata_["dup_check_done"] is True and "duplicate_charges" not in payment.metadata_


@pytest.mark.asyncio
async def test_sweep_single_attempt_needs_no_lookup(monkeypatch):
    payment = _paid_payment()
    svc, verify = _settlement(payment, {}, monkeypatch)

    await svc.check_duplicate_charges()

    verify.assert_not_awaited()
    assert payment.metadata_["dup_check_done"] is True


# ─── Admin : marquer remboursé ───────────────────────────────────────────────

def _admin(payment):
    found = MagicMock()
    found.scalar_one_or_none.return_value = payment
    db = MagicMock(execute=AsyncMock(return_value=found), commit=AsyncMock(), add=MagicMock(), flush=AsyncMock())
    return DuplicateChargeService(db)


@pytest.mark.asyncio
async def test_mark_refunded_once():
    payment = _paid_payment(duplicate_charges=[{"ref": "pay-1", "refunded_at": None}])
    svc = _admin(payment)

    row = await svc.mark_refunded("p1", "pay-1", "MP-1234", "admin-1")

    assert row["duplicates"][0]["refund_reference"] == "MP-1234"
    with pytest.raises(HTTPException) as exc:
        await svc.mark_refunded("p1", "pay-1", "MP-1234", "admin-1")
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_mark_refunded_unknown_ref():
    svc = _admin(_paid_payment(duplicate_charges=[{"ref": "pay-1"}]))
    with pytest.raises(HTTPException) as exc:
        await svc.mark_refunded("p1", "pay-9", "MP-1", "admin-1")
    assert exc.value.status_code == 404

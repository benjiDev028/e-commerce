"""Remboursements : gel des fonds pendant une réclamation, part boutique réduite."""
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services.settlement_service import SettlementService, refund_cut


def _tx(**over):
    data = dict(
        id="tx1", order_id="o1", tenant_id=7, tenant_net_amount=Decimal("89.00"),
        gross_amount=Decimal("100.00"), currency="USD", status="pending", release_at=None,
        refunded_amount=None, refund_cut=Decimal("0"), settled_at=None, collection="online",
    )
    data.update(over)
    return SimpleNamespace(**data)


def _svc(refunds=None, tx=None, fail=False):
    db = MagicMock(commit=AsyncMock(), rollback=AsyncMock())
    db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=tx)))
    fetch = AsyncMock(side_effect=RuntimeError("down")) if fail else AsyncMock(return_value=refunds or {})
    svc = SettlementService(db, fetch_order=AsyncMock(), fetch_refunds=fetch)
    svc.repo = MagicMock(
        list_due_for_release=AsyncMock(return_value=[]),
        transition_pending=AsyncMock(side_effect=lambda tx_id, st: _tx(id=tx_id)),
        release_pending=AsyncMock(), cancel_pending=AsyncMock(), add_commission_due=AsyncMock(),
    )
    return svc


def _decided(amount, mode="online"):
    return {"frozen_order_ids": [], "decided": [
        {"order_id": "o1", "status": "APPROVED", "amount_approved": str(amount),
         "order_total": "100.00", "currency": "USD", "payment_mode": mode},
    ]}


def test_refund_cut_is_proportional():
    assert refund_cut(Decimal("89"), Decimal("100"), Decimal("100")) == Decimal("89")
    assert refund_cut(Decimal("89"), Decimal("100"), Decimal("50")) == Decimal("44.50")
    assert refund_cut(Decimal("89"), Decimal("100"), Decimal("150")) == Decimal("89")


@pytest.mark.asyncio
async def test_order_down_blocks_releases():
    svc = _svc(fail=True)
    assert await svc.apply_refunds() is None


@pytest.mark.asyncio
async def test_pending_claim_freezes_release():
    svc = _svc()
    svc.repo.list_due_for_release = AsyncMock(return_value=[_tx(), _tx(id="tx2", order_id="o2")])
    await svc.release_due({"o1"})
    svc.repo.transition_pending.assert_awaited_once_with("tx2", "available")
    svc.repo.release_pending.assert_awaited_once_with(7, Decimal("89.00"))


@pytest.mark.asyncio
async def test_full_refund_cancels_blocked_funds():
    tx = _tx()
    svc = _svc(_decided("100.00"), tx)
    assert await svc.apply_refunds() == set()
    svc.repo.cancel_pending.assert_awaited_once_with(7, Decimal("89.00"))
    assert tx.status == "cancelled" and tx.refunded_amount == Decimal("100.00") and tx.refund_cut == Decimal("89.00")


@pytest.mark.asyncio
async def test_partial_refund_reduces_then_releases_rest():
    tx = _tx()
    svc = _svc(_decided("50.00"), tx)
    await svc.apply_refunds()
    svc.repo.cancel_pending.assert_awaited_once_with(7, Decimal("44.50"))
    assert tx.status == "pending" and tx.refund_cut == Decimal("44.50")

    svc.repo.list_due_for_release = AsyncMock(return_value=[tx])
    await svc.release_due(set())
    svc.repo.release_pending.assert_awaited_once_with(7, Decimal("44.50"))


@pytest.mark.asyncio
async def test_already_released_funds_are_taken_back():
    tx = _tx(status="available")
    svc = _svc(_decided("100.00"), tx)
    await svc.apply_refunds()
    svc.repo.add_commission_due.assert_awaited_once_with(7, Decimal("89.00"), "USD")
    svc.repo.cancel_pending.assert_not_awaited()


@pytest.mark.asyncio
async def test_cash_refund_left_to_the_shop():
    svc = _svc(_decided("100.00", mode="cash"), _tx())
    await svc.apply_refunds()
    svc.db.execute.assert_not_awaited()


@pytest.mark.asyncio
async def test_refund_applied_once():
    svc = _svc(_decided("100.00"), None)   # déjà appliqué : la requête ne trouve rien
    await svc.apply_refunds()
    svc.repo.cancel_pending.assert_not_awaited()

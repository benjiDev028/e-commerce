"""Règlement : déblocage après livraison + délai, annulation, espèces à la livraison."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.services import settlement_service as mod
from app.services.settlement_service import SettlementService


def _tx(**over):
    data = dict(
        id="tx1", order_id="o1", tenant_id=7, tenant_net_amount=Decimal("89.00"),
        gross_amount=Decimal("100.00"), currency="USD", status="pending", release_at=None,
    )
    data.update(over)
    return SimpleNamespace(**data)


def _service(monkeypatch, order=None, hold_days=7):
    db = MagicMock(commit=AsyncMock(), execute=AsyncMock())
    svc = SettlementService(db, fetch_order=AsyncMock(return_value=order))
    svc.repo = MagicMock(
        list_awaiting_delivery=AsyncMock(return_value=[]),
        list_due_for_release=AsyncMock(return_value=[]),
        set_release_at=AsyncMock(),
        transition_pending=AsyncMock(return_value=_tx()),
        release_pending=AsyncMock(),
        cancel_pending=AsyncMock(),
    )
    finance = MagicMock(
        get_settings=AsyncMock(return_value=SimpleNamespace(payout_hold_days=hold_days)),
        handle_payment_completed=AsyncMock(),
    )
    monkeypatch.setattr(mod, "FinanceService", lambda db: finance)
    return svc, finance


@pytest.mark.asyncio
async def test_delivered_order_schedules_release_after_hold(monkeypatch):
    delivered = datetime(2026, 10, 1, 12, tzinfo=timezone.utc)
    svc, _ = _service(monkeypatch, {"status": "DELIVERED", "delivered_at": delivered.isoformat()}, hold_days=7)
    svc.repo.list_awaiting_delivery = AsyncMock(return_value=[_tx()])

    await svc.sync_deliveries()

    svc.repo.set_release_at.assert_awaited_once_with("tx1", delivered + timedelta(days=7))
    svc.repo.cancel_pending.assert_not_awaited()


@pytest.mark.asyncio
async def test_undelivered_order_stays_blocked(monkeypatch):
    svc, _ = _service(monkeypatch, {"status": "SHIPPED"})
    svc.repo.list_awaiting_delivery = AsyncMock(return_value=[_tx()])

    await svc.sync_deliveries()

    svc.repo.set_release_at.assert_not_awaited()
    svc.repo.transition_pending.assert_not_awaited()


@pytest.mark.asyncio
async def test_cancelled_order_removes_blocked_funds(monkeypatch):
    svc, _ = _service(monkeypatch, {"status": "CANCELLED"})
    svc.repo.list_awaiting_delivery = AsyncMock(return_value=[_tx()])

    await svc.sync_deliveries()

    svc.repo.transition_pending.assert_awaited_once_with("tx1", "cancelled")
    svc.repo.cancel_pending.assert_awaited_once_with(7, Decimal("89.00"))


@pytest.mark.asyncio
async def test_order_service_down_is_retried_later(monkeypatch):
    svc, _ = _service(monkeypatch)
    svc.fetch_order = AsyncMock(side_effect=RuntimeError("order down"))
    svc.repo.list_awaiting_delivery = AsyncMock(return_value=[_tx()])

    await svc.sync_deliveries()  # ne lève pas

    svc.repo.set_release_at.assert_not_awaited()


@pytest.mark.asyncio
async def test_due_funds_released_once(monkeypatch):
    svc, _ = _service(monkeypatch)
    svc.repo.list_due_for_release = AsyncMock(return_value=[_tx(), _tx(id="tx2")])
    # tx2 déjà traitée par un autre worker
    svc.repo.transition_pending = AsyncMock(side_effect=[_tx(), None])

    await svc.release_due()

    svc.repo.release_pending.assert_awaited_once_with(7, Decimal("89.00"))


@pytest.mark.asyncio
async def test_unpaid_delivered_pay_on_delivery_is_cash(monkeypatch):
    svc, finance = _service(monkeypatch, {"status": "DELIVERED"})
    payment = SimpleNamespace(
        id="p1", order_id="o1", tenant_id=7, amount=Decimal("100.00"), currency="USD", metadata_=None,
    )
    found = MagicMock()
    found.scalars.return_value.all.return_value = [payment]
    marked = MagicMock()
    marked.scalar_one_or_none.return_value = "p1"
    svc.db.execute = AsyncMock(side_effect=[found, marked])
    publish = AsyncMock()
    monkeypatch.setattr("app.core.events.publish_event", publish)

    await svc.collect_cash_on_delivery()

    kwargs = finance.handle_payment_completed.await_args.kwargs
    assert kwargs["collection"] == "cash" and kwargs["payment_id"] == "p1"
    publish.assert_awaited_once()


@pytest.mark.asyncio
async def test_paid_payment_without_transaction_is_healed(monkeypatch):
    svc, finance = _service(monkeypatch, {"payment_status": "PAID"})
    payment = SimpleNamespace(
        id="p1", order_id="o1", tenant_id=7, amount=Decimal("100.00"), currency="USD", metadata_={},
    )
    rows = MagicMock()
    rows.all.return_value = [(payment, None)]  # pas de transaction finance
    svc.db.execute = AsyncMock(side_effect=[rows, MagicMock()])
    publish = AsyncMock()
    monkeypatch.setattr("app.core.events.publish_event", publish)

    await svc.heal_paid_payments()

    assert finance.handle_payment_completed.await_args.kwargs["collection"] == "online"
    publish.assert_not_awaited()  # la commande est déjà marquée payée


@pytest.mark.asyncio
async def test_order_not_marked_paid_gets_event_again(monkeypatch):
    svc, finance = _service(monkeypatch, {"payment_status": "UNPAID", "status": "DELIVERED"})
    payment = SimpleNamespace(
        id="p1", order_id="o1", tenant_id=7, amount=Decimal("135.00"), currency="USD", metadata_={},
    )
    rows = MagicMock()
    rows.all.return_value = [(payment, "tx1")]
    svc.db.execute = AsyncMock(side_effect=[rows, MagicMock()])
    publish = AsyncMock()
    monkeypatch.setattr("app.core.events.publish_event", publish)

    await svc.heal_paid_payments()

    finance.handle_payment_completed.assert_not_awaited()
    assert publish.await_args.args[0] == "payment.completed"

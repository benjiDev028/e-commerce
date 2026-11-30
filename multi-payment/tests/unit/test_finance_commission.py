"""Commissions (option A : commission et frais de paiement à la charge de la boutique),
taux et réglages modifiables par l'admin."""
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.core.config import settings
from app.db.schemas.finance import PayoutRequestCreate, PlatformSettingsUpdate
from app.services.finance_service import FinanceService


def _service(settings_row=None):
    db = MagicMock()
    db.commit = AsyncMock()
    db.rollback = AsyncMock()
    svc = FinanceService(db)
    svc.repo = MagicMock()
    svc.repo.get_settings = AsyncMock(return_value=settings_row)
    svc.repo.get_transaction_by_payment_id = AsyncMock(return_value=None)
    svc.repo.create_transaction = AsyncMock()
    svc.repo.add_pending = AsyncMock()
    svc.repo.add_commission_due = AsyncMock()
    return svc


def _row(commission="8.00", fee="3.00", hold=7, minimum="10.00"):
    return SimpleNamespace(
        platform_commission_pct=Decimal(commission),
        maishapay_fee_pct=Decimal(fee),
        payout_hold_days=hold,
        min_payout_amount=Decimal(minimum),
        updated_by="admin-1",
        updated_at=None,
    )


def _update(**over):
    data = dict(platform_commission_pct="8", maishapay_fee_pct="3", payout_hold_days=7, min_payout_amount="10")
    data.update(over)
    return PlatformSettingsUpdate(**{k: Decimal(v) if isinstance(v, str) else v for k, v in data.items()})


def test_settings_expose_default_rates():
    assert settings.PLATFORM_COMMISSION_PCT == 8.0
    assert settings.MAISHAPAY_FEE_PCT == 3.0


@pytest.mark.asyncio
async def test_online_payment_fees_charged_to_shop_and_held():
    svc = _service(_row("8.00", "3.00"))

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("100.00"), "usd")

    tx = svc.repo.create_transaction.await_args.args[0]
    assert tx.platform_fee_amount == Decimal("8.00")
    assert tx.maishapay_fee_amount == Decimal("3.00")
    assert tx.platform_net_amount == Decimal("8.00")
    assert tx.tenant_net_amount == Decimal("89.00")
    assert (tx.status, tx.collection) == ("pending", "online")
    # Bloqué, pas disponible : le vendeur ne peut pas retirer avant livraison.
    svc.repo.add_pending.assert_awaited_once_with(7, Decimal("89.00"), "USD")
    svc.repo.add_commission_due.assert_not_awaited()
    svc.db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_zero_commission_platform_never_loses_money():
    svc = _service(_row("0.00", "3.00"))

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("100.00"), "USD")

    tx = svc.repo.create_transaction.await_args.args[0]
    assert tx.platform_net_amount == Decimal("0.00")
    assert tx.tenant_net_amount == Decimal("97.00")


@pytest.mark.asyncio
async def test_cash_on_delivery_creates_commission_due():
    svc = _service(_row("8.00", "3.00"))

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("100.00"), "USD", collection="cash")

    tx = svc.repo.create_transaction.await_args.args[0]
    assert (tx.status, tx.collection) == ("cash", "cash")
    assert tx.maishapay_fee_amount == Decimal("0.00")  # pas passé par MaishaPay
    svc.repo.add_commission_due.assert_awaited_once_with(7, Decimal("8.00"), "USD")
    svc.repo.add_pending.assert_not_awaited()


@pytest.mark.asyncio
async def test_falls_back_to_config_without_settings_row(monkeypatch):
    monkeypatch.setattr(settings, "PLATFORM_COMMISSION_PCT", 8.0)
    monkeypatch.setattr(settings, "MAISHAPAY_FEE_PCT", 3.0)
    svc = _service(None)

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("100.00"), "USD")

    assert svc.repo.create_transaction.await_args.args[0].tenant_net_amount == Decimal("89.00")


@pytest.mark.asyncio
async def test_update_settings_saves_all_fields():
    svc = _service(_row("0.00", "2.50", 3, "5.00"))
    svc.repo.save_settings = AsyncMock(return_value=_row("0.00", "2.50", 3, "5.00"))

    out = await svc.update_settings(
        _update(platform_commission_pct="0", maishapay_fee_pct="2.5", payout_hold_days=3, min_payout_amount="5"),
        admin_user_id="admin-1",
    )

    values = svc.repo.save_settings.await_args.args[0]
    assert values["platform_commission_pct"] == Decimal("0")
    assert values["payout_hold_days"] == 3
    svc.db.commit.assert_awaited_once()
    assert out.payout_hold_days == 3 and out.min_payout_amount == Decimal("5.00")


def test_zero_commission_is_accepted():
    assert _update(platform_commission_pct="0").platform_commission_pct == Decimal("0")


@pytest.mark.parametrize("over", [
    {"platform_commission_pct": "51"},
    {"platform_commission_pct": "-1"},
    {"maishapay_fee_pct": "21"},
    {"platform_commission_pct": "8.123"},
    {"payout_hold_days": 61},
    {"payout_hold_days": -1},
    {"min_payout_amount": "-5"},
])
def test_settings_update_rejects_invalid(over):
    with pytest.raises(ValidationError):
        _update(**over)


@pytest.mark.asyncio
async def test_payout_below_minimum_refused():
    svc = _service(_row(minimum="10.00"))
    svc.repo.get_balance = AsyncMock(return_value=SimpleNamespace(available_amount=Decimal("50"), currency="USD"))
    with pytest.raises(HTTPException) as exc:
        await svc.request_payout(7, PayoutRequestCreate(amount=Decimal("5"), phone_number="+243810000000"))
    assert exc.value.status_code == 400
    assert "minimum" in exc.value.detail


# ─── Frais payés par le client (modèle du 2026-11-21) ────────────────────────

def _fees(seller="20.00", m="3.5", z="2"):
    return {"seller_subtotal": seller, "maishapay_pct": m, "zariha_pct": z, "service_fee": "1.14"}


@pytest.mark.asyncio
async def test_client_fees_shop_keeps_its_price_minus_commission():
    # Exemple validé : vendeur 20, client paie 21,14 ; commission boutique 8 %.
    svc = _service(_row("8.00", "3.00"))

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("21.14"), "USD", fees=_fees())

    tx = svc.repo.create_transaction.await_args.args[0]
    assert tx.seller_amount == Decimal("20.00")
    assert tx.maishapay_fee_pct == Decimal("3.5")       # figé à la commande, pas la config (3 %)
    assert tx.maishapay_fee_amount == Decimal("0.74")
    assert tx.zariha_fee_amount == Decimal("0.40")
    assert tx.platform_fee_amount == Decimal("1.60")    # 8 % du prix vendeur
    assert tx.platform_net_amount == Decimal("2.00")    # commission + part Zariha
    assert tx.tenant_net_amount == Decimal("18.40")
    # Tout est réparti : rien ne se perd ni ne se crée.
    assert tx.tenant_net_amount + tx.platform_net_amount + tx.maishapay_fee_amount == tx.gross_amount
    svc.repo.add_pending.assert_awaited_once_with(7, Decimal("18.40"), "USD")


@pytest.mark.asyncio
async def test_client_fees_zero_commission_shop_gets_full_price():
    svc = _service(_row("0.00", "3.00"))

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("21.14"), "USD", fees=_fees())

    tx = svc.repo.create_transaction.await_args.args[0]
    assert tx.tenant_net_amount == Decimal("20.00")
    assert tx.platform_net_amount == Decimal("0.40")


@pytest.mark.asyncio
async def test_payment_without_fee_snapshot_keeps_old_model():
    # Paiement créé avant la mise à jour : calcul inchangé.
    svc = _service(_row("8.00", "3.00"))

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("100.00"), "USD", fees=None)

    tx = svc.repo.create_transaction.await_args.args[0]
    assert tx.seller_amount is None
    assert tx.tenant_net_amount == Decimal("89.00")

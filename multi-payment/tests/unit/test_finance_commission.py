"""Commissions : taux lus en base (modifiables par l'admin), repli sur la config."""
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from pydantic import ValidationError

from app.core.config import settings
from app.db.schemas.finance import PlatformSettingsUpdate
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
    svc.repo.upsert_balance = AsyncMock()
    return svc


def _row(commission, fee):
    return SimpleNamespace(
        platform_commission_pct=Decimal(commission),
        maishapay_fee_pct=Decimal(fee),
        updated_by="admin-1",
        updated_at=None,
    )


def test_settings_expose_default_rates():
    assert settings.PLATFORM_COMMISSION_PCT == 8.0
    assert settings.MAISHAPAY_FEE_PCT == 3.0


@pytest.mark.asyncio
async def test_payment_completed_uses_db_rates():
    svc = _service(_row("10.00", "3.00"))

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("100.00"), "usd")

    tx = svc.repo.create_transaction.await_args.args[0]
    assert tx.platform_fee_pct == Decimal("10.00")
    assert tx.platform_fee_amount == Decimal("10.00")
    assert tx.maishapay_fee_amount == Decimal("3.00")
    assert tx.platform_net_amount == Decimal("7.00")
    assert tx.tenant_net_amount == Decimal("90.00")
    svc.repo.upsert_balance.assert_awaited_once_with(7, Decimal("90.00"), "USD")
    svc.db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_payment_completed_falls_back_to_config(monkeypatch):
    monkeypatch.setattr(settings, "PLATFORM_COMMISSION_PCT", 8.0)
    monkeypatch.setattr(settings, "MAISHAPAY_FEE_PCT", 3.0)
    svc = _service(None)

    await svc.handle_payment_completed("p1", "o1", 7, Decimal("100.00"), "USD")

    tx = svc.repo.create_transaction.await_args.args[0]
    assert tx.tenant_net_amount == Decimal("92.00")
    assert tx.platform_net_amount == Decimal("5.00")


@pytest.mark.asyncio
async def test_update_settings_saves_and_commits():
    svc = _service(_row("6.00", "2.50"))
    svc.repo.save_settings = AsyncMock(return_value=_row("6.00", "2.50"))

    out = await svc.update_settings(
        PlatformSettingsUpdate(platform_commission_pct=Decimal("6"), maishapay_fee_pct=Decimal("2.5")),
        admin_user_id="admin-1",
    )

    svc.repo.save_settings.assert_awaited_once_with(
        platform_commission_pct=Decimal("6"), maishapay_fee_pct=Decimal("2.5"), updated_by="admin-1",
    )
    svc.db.commit.assert_awaited_once()
    assert out.platform_commission_pct == Decimal("6.00")


@pytest.mark.parametrize("commission, fee", [
    ("51", "3"),     # au-dessus du plafond
    ("-1", "0"),     # négatif
    ("5", "6"),      # frais > commission : la plateforme perdrait de l'argent
    ("8.123", "3"),  # plus de 2 décimales
])
def test_settings_update_rejects_invalid(commission, fee):
    with pytest.raises(ValidationError):
        PlatformSettingsUpdate(platform_commission_pct=Decimal(commission), maishapay_fee_pct=Decimal(fee))

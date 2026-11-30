"""En production, MaishaPay doit être en mode réel (sinon aucun argent encaissé)."""
import pytest

from app.core.config import Settings

BASE = dict(DATABASE_URL="postgresql+asyncpg://x", JWT_SECRET="s", ENVIRONMENT="production",
            MAISHAPAY_PUBLIC_KEY="pk-real", MAISHAPAY_SECRET_KEY="sk-real")


def test_production_refuses_sandbox(monkeypatch):
    monkeypatch.delenv("MAISHAPAY_ALLOW_SANDBOX", raising=False)
    with pytest.raises(RuntimeError, match="GATEWAY_MODE"):
        Settings(**BASE, MAISHAPAY_GATEWAY_MODE=0, MAISHAPAY_ALLOW_SANDBOX=False)


def test_production_live_ok():
    assert Settings(**BASE, MAISHAPAY_GATEWAY_MODE=1).MAISHAPAY_GATEWAY_MODE == 1


def test_qa_can_allow_sandbox_explicitly():
    assert Settings(**BASE, MAISHAPAY_GATEWAY_MODE=0, MAISHAPAY_ALLOW_SANDBOX=True).MAISHAPAY_ALLOW_SANDBOX

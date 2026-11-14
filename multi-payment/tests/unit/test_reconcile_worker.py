"""Réconciliation en arrière-plan : cadence et clé interne."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api import internal_router
from app.core.config import settings
from app.services.reconcile_worker import check_interval, is_due

NOW = datetime(2026, 11, 13, 12, 0, tzinfo=timezone.utc)


def _payment(created_hours_ago, last_check_min_ago=None):
    meta = {}
    if last_check_min_ago is not None:
        meta["last_reconcile_at"] = (NOW - timedelta(minutes=last_check_min_ago)).isoformat()
    return SimpleNamespace(metadata_=meta, updated_at=None,
                           created_at=NOW - timedelta(hours=created_hours_ago))


def test_interval_grows_with_age():
    assert check_interval(timedelta(minutes=5)) == timedelta(seconds=settings.RECONCILE_INTERVAL_SECONDS)
    assert check_interval(timedelta(hours=3)) == timedelta(minutes=15)
    assert check_interval(timedelta(days=3)) == timedelta(hours=2)


def test_never_checked_is_due():
    assert is_due(_payment(0.1), NOW)


def test_corrupted_timestamp_is_due():
    p = _payment(0.1)
    p.metadata_["last_reconcile_at"] = "pas une date"
    assert is_due(p, NOW)


def test_day_old_payment_checked_recently_is_not_due():
    assert not is_due(_payment(5, last_check_min_ago=10), NOW)
    assert is_due(_payment(5, last_check_min_ago=20), NOW)


def test_internal_key_required(monkeypatch):
    monkeypatch.setattr(settings, "INTERNAL_API_KEY", "secret")
    internal_router.require_internal_key("secret")
    with pytest.raises(HTTPException):
        internal_router.require_internal_key("mauvaise")


def test_internal_key_missing_config_refuses(monkeypatch):
    monkeypatch.setattr(settings, "INTERNAL_API_KEY", "")
    with pytest.raises(HTTPException):
        internal_router.require_internal_key("")

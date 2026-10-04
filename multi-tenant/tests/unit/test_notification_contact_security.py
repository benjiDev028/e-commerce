"""Régression : l'email des owners n'est plus exposé publiquement."""
import pytest
from fastapi import HTTPException

from app.core.dependencies import internal


def test_route_requires_internal_key():
    from app.api.tenant_router import router

    route = next(r for r in router.routes if r.path.endswith("/{tenant_id}/notification-contact"))
    deps = {d.call for d in route.dependant.dependencies}
    assert internal.require_internal_key in deps


def test_wrong_key_rejected(monkeypatch):
    monkeypatch.setattr(internal.settings, "INTERNAL_API_KEY", "secret-key")
    with pytest.raises(HTTPException) as exc:
        internal.require_internal_key("wrong")
    assert exc.value.status_code == 401
    internal.require_internal_key("secret-key")  # ne lève pas


def test_missing_key_fail_closed_in_production(monkeypatch):
    monkeypatch.setattr(internal.settings, "INTERNAL_API_KEY", "")
    monkeypatch.setattr(internal.settings, "ENVIRONMENT", "production")
    with pytest.raises(HTTPException) as exc:
        internal.require_internal_key("")
    assert exc.value.status_code == 401

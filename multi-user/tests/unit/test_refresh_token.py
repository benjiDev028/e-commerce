"""Refresh : le nouvel access token porte le rôle et l'email relus en base."""
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from jose import jwt

from app.core.config import settings
from app.db.models.user import UserRole
from app.services.auth_service import AuthService, TokenError


def _service(user):
    stored = SimpleNamespace(
        user_id=user.id if user else uuid.uuid4(),
        is_revoked=False,
        expires_at=datetime.now(timezone.utc) + timedelta(days=1),
    )
    svc = AuthService.__new__(AuthService)
    svc.users = Mock(get_by_id=AsyncMock(return_value=user))
    svc.tokens = Mock(get_by_hash=AsyncMock(return_value=stored), revoke=AsyncMock(), create=AsyncMock())
    return svc


def _user(**over):
    data = dict(id=uuid.uuid4(), email="owner@example.com", role=UserRole.owner, is_active=True)
    data.update(over)
    return SimpleNamespace(**data)


def _claims(token):
    return jwt.decode(
        token, settings.JWT_SECRET, algorithms=[settings.ALGORITHM],
        audience=settings.JWT_AUDIENCE, issuer=settings.JWT_ISSUER,
    )


@pytest.mark.asyncio
async def test_refresh_carries_current_role_and_email():
    user = _user()
    svc = _service(user)

    out = await svc.refresh("refresh-raw")

    claims = _claims(out["access_token"])
    assert claims["sub"] == str(user.id)
    assert claims["role"] == "owner"
    assert claims["email"] == "owner@example.com"
    assert out["user"] is user
    svc.tokens.revoke.assert_awaited_once()
    svc.tokens.create.assert_awaited_once()


@pytest.mark.asyncio
@pytest.mark.parametrize("user", [None, _user(is_active=False)])
async def test_refresh_rejected_for_missing_or_inactive_user(user):
    svc = _service(user)

    with pytest.raises(TokenError):
        await svc.refresh("refresh-raw")

    svc.tokens.create.assert_not_awaited()

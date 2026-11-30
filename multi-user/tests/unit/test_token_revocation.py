"""Durée des jetons (en secondes) et fermeture des sessions avant expiration."""
import time
import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from jose import jwt

from app.core import redis_client
from app.core.config import settings
from app.core.security import create_access_token
from app.db.models.user import UserRole
from app.db.schemas.user import UserAdminUpdate, UserChangePassword
from app.services import user_service as user_service_module
from app.services.auth_service import AuthService
from app.services.user_service import UserService


def _claims(token):
    return jwt.decode(
        token, settings.JWT_SECRET, algorithms=[settings.ALGORITHM],
        audience=settings.JWT_AUDIENCE, issuer=settings.JWT_ISSUER,
    )


class FakeRedis:
    def __init__(self):
        self.store = {}
        self.fail = False

    async def setex(self, key, ttl, value):
        self.store[key] = (value, ttl)

    async def mget(self, *keys):
        if self.fail:
            raise ConnectionError("redis down")
        return [self.store.get(k, (None,))[0] for k in keys]


@pytest.fixture
def fake_redis(monkeypatch):
    r = FakeRedis()
    monkeypatch.setattr(redis_client, "get_redis", AsyncMock(return_value=r))
    return r


def _user(**over):
    data = dict(id=uuid.uuid4(), email="u@example.com", role=UserRole.customer,
                is_active=True, password_hash="hash", first_name=None, last_name=None,
                phone_number=None)
    data.update(over)
    return SimpleNamespace(**data)


# ---------------------------------------------------------------- durées

def test_access_token_ttl_is_in_seconds():
    claims = _claims(create_access_token({"sub": str(uuid.uuid4()), "role": "customer"}))
    assert claims["exp"] - claims["iat"] == settings.ACCESS_TOKEN_TTL == 900


@pytest.mark.asyncio
async def test_refresh_token_stored_expiry_is_seven_days():
    svc = AuthService.__new__(AuthService)
    svc.tokens = Mock(create=AsyncMock())
    await svc._issue_tokens(_user())
    stored = svc.tokens.create.await_args.args[0]
    delta = stored.expires_at - datetime.now(timezone.utc)
    assert timedelta(days=6, hours=23) < delta <= timedelta(days=7)


# ---------------------------------------------------------------- lecture Redis

@pytest.mark.asyncio
async def test_blacklisted_jti_is_revoked(fake_redis):
    fake_redis.store["jwt_blacklist:abc"] = ("1", 900)
    assert await redis_client.is_payload_revoked({"jti": "abc", "sub": "u1", "iat": 1})


@pytest.mark.asyncio
async def test_token_issued_before_user_cutoff_is_revoked(fake_redis):
    now = int(time.time())
    fake_redis.store["jwt_user_cutoff:u1"] = (str(now), 900)
    assert await redis_client.is_payload_revoked({"jti": "a", "sub": "u1", "iat": now - 1})
    # Émis dans la même seconde ou après (nouveau jeton rendu) : accepté
    assert not await redis_client.is_payload_revoked({"jti": "b", "sub": "u1", "iat": now})
    assert not await redis_client.is_payload_revoked({"jti": "c", "sub": "u2", "iat": now - 1})


@pytest.mark.asyncio
async def test_redis_down_does_not_block_requests(fake_redis):
    fake_redis.fail = True
    assert not await redis_client.is_payload_revoked({"jti": "a", "sub": "u1", "iat": 1})


@pytest.mark.asyncio
async def test_cutoff_lives_as_long_as_an_access_token(fake_redis):
    await redis_client.revoke_user_access_tokens("u1")
    value, ttl = fake_redis.store["jwt_user_cutoff:u1"]
    assert ttl == settings.ACCESS_TOKEN_TTL
    assert abs(int(value) - time.time()) < 5


# ---------------------------------------------------------------- qui ferme quoi

def _user_service(user):
    svc = UserService.__new__(UserService)
    svc.repo = Mock(get_by_id=AsyncMock(return_value=user), update=AsyncMock(side_effect=lambda u: u), db=Mock())
    svc.refresh_tokens = Mock(revoke_all_for_user=AsyncMock())
    svc.notifications = Mock(send_email=AsyncMock())
    return svc


@pytest.fixture
def cutoff(monkeypatch):
    mock = AsyncMock()
    monkeypatch.setattr(user_service_module, "revoke_user_access_tokens", mock)
    return mock


@pytest.mark.asyncio
async def test_change_password_ends_all_sessions_and_returns_new_tokens(monkeypatch, cutoff):
    user = _user()
    svc = _user_service(user)
    monkeypatch.setattr(user_service_module, "verify_password_async", AsyncMock(return_value=True))
    monkeypatch.setattr(user_service_module, "hash_password_async", AsyncMock(return_value="new-hash"))
    tokens = {"access_token": "a", "refresh_token": "r", "token_type": "bearer"}
    monkeypatch.setattr(AuthService, "__init__", lambda self, db: None)
    monkeypatch.setattr(AuthService, "_issue_tokens", AsyncMock(return_value=tokens))

    out = await svc.change_password(user.id, UserChangePassword(current_password="Old-pass1!", new_password="New-pass1!x"))

    assert out == tokens
    assert user.password_hash == "new-hash"
    svc.refresh_tokens.revoke_all_for_user.assert_awaited_once_with(user.id)
    cutoff.assert_awaited_once_with(user.id)


@pytest.mark.asyncio
async def test_reset_password_ends_all_sessions(monkeypatch, fake_redis):
    user = _user()
    svc = AuthService.__new__(AuthService)
    svc.db = Mock(commit=AsyncMock())
    svc.users = Mock(get_by_email=AsyncMock(return_value=user))
    svc.resets = Mock(get_valid=AsyncMock(return_value=object()), mark_used=AsyncMock())
    svc.tokens = Mock(revoke_all_for_user=AsyncMock())
    monkeypatch.setattr("app.services.auth_service.hash_password_async", AsyncMock(return_value="h"))

    await svc.reset_password(user.email, "CODE1234", "New-pass1!x")

    svc.tokens.revoke_all_for_user.assert_awaited_once_with(user.id)
    assert f"jwt_user_cutoff:{user.id}" in fake_redis.store


@pytest.mark.asyncio
async def test_deactivation_ends_all_sessions(cutoff):
    user = _user()
    svc = _user_service(user)
    await svc.update_user_info(user.id, UserAdminUpdate(is_active=False))
    svc.refresh_tokens.revoke_all_for_user.assert_awaited_once_with(user.id)
    cutoff.assert_awaited_once_with(user.id)


@pytest.mark.asyncio
async def test_role_change_revokes_access_tokens_only(cutoff):
    user = _user(role=UserRole.owner)
    svc = _user_service(user)
    await svc.update_user_info(user.id, UserAdminUpdate(role="customer"))
    cutoff.assert_awaited_once_with(user.id)
    svc.refresh_tokens.revoke_all_for_user.assert_not_awaited()


@pytest.mark.asyncio
async def test_profile_edit_keeps_sessions(cutoff):
    user = _user()
    svc = _user_service(user)
    await svc.update_user_info(user.id, UserAdminUpdate(first_name="Jo"))
    cutoff.assert_not_awaited()
    svc.refresh_tokens.revoke_all_for_user.assert_not_awaited()

"""Connexion Google : vérification de l'ID token et logique de compte."""
import datetime as dt
import time
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from google.auth import crypt
from google.auth import jwt as google_jwt
from sqlalchemy.exc import IntegrityError

from app.core import google_auth
from app.core.google_auth import GoogleTokenError, decode_google_id_token
from app.services import auth_service as auth_mod
from app.services.auth_service import AccountDisabled, AuthService, InvalidCredentials

CLIENT_ID = "test-client.apps.googleusercontent.com"


# ─── Clés de test (équivalent des certificats Google) ────────────────────────

def _keypair(kid):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "test")])
    now = dt.datetime.now(dt.timezone.utc)
    cert = (
        x509.CertificateBuilder().subject_name(name).issuer_name(name)
        .public_key(key.public_key()).serial_number(1)
        .not_valid_before(now - dt.timedelta(days=1)).not_valid_after(now + dt.timedelta(days=1))
        .sign(key, hashes.SHA256())
    )
    pem_key = key.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption(),
    )
    signer = crypt.RSASigner.from_string(pem_key, key_id=kid)
    return signer, cert.public_bytes(serialization.Encoding.PEM).decode()


SIGNER, CERT = _keypair("k1")
OTHER_SIGNER, _ = _keypair("k1")  # même kid, autre clé → signature invalide
CERTS = {"k1": CERT}


def _token(signer=SIGNER, **over):
    now = int(time.time())
    payload = {
        "iss": "https://accounts.google.com", "aud": CLIENT_ID, "sub": "1234567890",
        "email": "Jane@Example.com", "email_verified": True,
        "given_name": "Jane", "family_name": "Doe", "iat": now, "exp": now + 600,
    }
    payload.update(over)
    return google_jwt.encode(signer, payload).decode()


# ─── decode_google_id_token ──────────────────────────────────────────────────

def test_valid_token_decoded():
    claims = decode_google_id_token(_token(), CERTS, CLIENT_ID)
    assert claims["sub"] == "1234567890"


@pytest.mark.parametrize("token", [
    _token(aud="autre-client.apps.googleusercontent.com"),  # mauvaise audience
    _token(iss="https://evil.example.com"),                 # mauvais émetteur
    _token(iat=int(time.time()) - 7200, exp=int(time.time()) - 3600),  # expiré
    _token(signer=OTHER_SIGNER),                            # signé par une autre clé
    _token(sub=""),                                         # sub manquant
])
def test_invalid_tokens_rejected(token):
    with pytest.raises(GoogleTokenError):
        decode_google_id_token(token, CERTS, CLIENT_ID)


def test_unknown_key_id_rejected():
    with pytest.raises(GoogleTokenError, match="Certificate for key id"):
        decode_google_id_token(_token(), {"autre": CERT}, CLIENT_ID)


@pytest.mark.asyncio
async def test_verify_refuses_when_not_configured(monkeypatch):
    monkeypatch.setattr(google_auth.settings, "GOOGLE_CLIENT_ID", "")
    with pytest.raises(GoogleTokenError):
        await google_auth.verify_google_id_token(_token())


@pytest.mark.asyncio
async def test_verify_reloads_certs_on_key_rotation(monkeypatch):
    monkeypatch.setattr(google_auth.settings, "GOOGLE_CLIENT_ID", CLIENT_ID)
    get_certs = AsyncMock(side_effect=[{"ancienne": CERT}, CERTS])
    monkeypatch.setattr(google_auth, "_get_certs", get_certs)
    claims = await google_auth.verify_google_id_token(_token())
    assert claims["sub"] == "1234567890"
    assert get_certs.await_args_list[1].kwargs == {"force": True}


# ─── AuthService.login_with_google ───────────────────────────────────────────

def _claims(**over):
    c = {"sub": "g-sub-1", "email": "Jane@Example.com", "email_verified": True,
         "given_name": "Jane", "family_name": "Doe"}
    c.update(over)
    return c


def _user(**over):
    u = SimpleNamespace(id=uuid.uuid4(), email="jane@example.com", role="customer",
                        is_active=True, email_verified=True, password_hash="$2b$hash")
    u.__dict__.update(over)
    return u


def _service(monkeypatch, claims):
    monkeypatch.setattr(auth_mod, "verify_google_id_token", AsyncMock(return_value=claims))
    svc = AuthService.__new__(AuthService)
    svc.users = Mock(get_by_email=AsyncMock(return_value=None), get_by_id=AsyncMock(),
                     update=AsyncMock())
    svc.identities = Mock(get_by_provider=AsyncMock(return_value=None),
                          link=AsyncMock(side_effect=lambda identity, user=None: identity))
    svc.tokens = Mock(create=AsyncMock(), revoke_all_for_user=AsyncMock())
    return svc


@pytest.mark.asyncio
async def test_new_google_user_created(monkeypatch):
    svc = _service(monkeypatch, _claims())
    tokens = await svc.login_with_google("tok")

    identity, = svc.identities.link.await_args.args
    user = svc.identities.link.await_args.kwargs["user"]
    assert identity.provider == "google" and identity.provider_user_id == "g-sub-1"
    assert user.email == "jane@example.com"          # normalisé
    assert user.password_hash is None and user.email_verified is True
    assert user.role.value == "customer" and user.is_active is True
    assert tokens["access_token"] and tokens["refresh_token"]


@pytest.mark.asyncio
async def test_existing_identity_logs_in_without_linking(monkeypatch):
    svc = _service(monkeypatch, _claims())
    user = _user()
    svc.identities.get_by_provider.return_value = SimpleNamespace(user_id=user.id)
    svc.users.get_by_id.return_value = user

    await svc.login_with_google("tok")
    svc.identities.link.assert_not_awaited()
    svc.users.get_by_email.assert_not_awaited()


@pytest.mark.asyncio
async def test_existing_verified_account_linked_password_kept(monkeypatch):
    svc = _service(monkeypatch, _claims())
    user = _user(email_verified=True)
    svc.users.get_by_email.return_value = user

    await svc.login_with_google("tok")
    assert user.password_hash == "$2b$hash"
    svc.tokens.revoke_all_for_user.assert_not_awaited()
    assert svc.identities.link.await_args.args[0].user_id == user.id


@pytest.mark.asyncio
async def test_unverified_account_takeover_prevented(monkeypatch):
    """Un compte créé avec cet email SANS le prouver perd son mot de passe et ses sessions."""
    svc = _service(monkeypatch, _claims())
    user = _user(email_verified=False)
    svc.users.get_by_email.return_value = user

    await svc.login_with_google("tok")
    assert user.password_hash is None
    assert user.email_verified is True
    svc.tokens.revoke_all_for_user.assert_awaited_once_with(user.id)


@pytest.mark.asyncio
async def test_google_email_not_verified_rejected(monkeypatch):
    svc = _service(monkeypatch, _claims(email_verified=False))
    with pytest.raises(InvalidCredentials):
        await svc.login_with_google("tok")
    svc.users.get_by_email.assert_not_awaited()


@pytest.mark.asyncio
async def test_invalid_google_token_rejected(monkeypatch):
    svc = _service(monkeypatch, _claims())
    monkeypatch.setattr(auth_mod, "verify_google_id_token", AsyncMock(side_effect=GoogleTokenError("bad")))
    with pytest.raises(InvalidCredentials):
        await svc.login_with_google("tok")


@pytest.mark.asyncio
async def test_inactive_account_rejected(monkeypatch):
    svc = _service(monkeypatch, _claims())
    user = _user(is_active=False)
    svc.identities.get_by_provider.return_value = SimpleNamespace(user_id=user.id)
    svc.users.get_by_id.return_value = user
    with pytest.raises(AccountDisabled):
        await svc.login_with_google("tok")
    svc.tokens.create.assert_not_awaited()


@pytest.mark.asyncio
async def test_concurrent_first_login_reuses_identity(monkeypatch):
    svc = _service(monkeypatch, _claims())
    user = _user()
    svc.identities.link.side_effect = IntegrityError("insert", {}, Exception("dup"))
    svc.identities.get_by_provider.side_effect = [None, SimpleNamespace(user_id=user.id)]
    svc.users.get_by_id.return_value = user

    tokens = await svc.login_with_google("tok")
    assert tokens["access_token"]


# ─── Route ───────────────────────────────────────────────────────────────────

def test_route_returns_503_when_not_configured(monkeypatch):
    from fastapi.testclient import TestClient

    from app.api.endpoints import auth_router
    from app.main import app

    monkeypatch.setattr(auth_router.settings, "GOOGLE_CLIENT_ID", "")
    resp = TestClient(app).post("/v1/auth/google", json={"id_token": "x" * 40})
    assert resp.status_code == 503


# ─── /users/me et changement de mot de passe ─────────────────────────────────

@pytest.mark.asyncio
async def test_me_exposes_auth_methods():
    from datetime import datetime, timezone

    from app.services.user_service import UserService

    now = datetime.now(timezone.utc)
    user = SimpleNamespace(id=uuid.uuid4(), email="jane@example.com", role="customer", is_active=True,
                           email_verified=True, first_name="Jane", last_name=None, phone_number=None,
                           created_at=now, updated_at=now, password_hash=None)
    svc = UserService.__new__(UserService)
    svc.repo = Mock(get_by_id=AsyncMock(return_value=user))
    svc.identities = Mock(list_providers=AsyncMock(return_value=["google"]))

    me = await svc.get_me(user.id)
    assert me["has_password"] is False and me["auth_providers"] == ["google"]
    assert me["email"] == "jane@example.com"


@pytest.mark.asyncio
async def test_change_password_without_password_explains_google():
    from fastapi import HTTPException

    from app.services.user_service import UserService

    svc = UserService.__new__(UserService)
    svc.repo = Mock(get_by_id=AsyncMock(return_value=_user(password_hash=None)), update=AsyncMock())
    with pytest.raises(HTTPException) as exc:
        await svc.change_password(uuid.uuid4(), SimpleNamespace(current_password="x", new_password="y"))
    assert exc.value.status_code == 400 and "Google" in exc.value.detail
    svc.repo.update.assert_not_awaited()


def test_clock_skew_tolerance_is_configurable():
    """Horloge locale en retard de 90 s : refusé avec 10 s de tolérance, accepté avec 120 s."""
    future = int(time.time()) + 90
    token = _token(iat=future, exp=future + 3600)
    with pytest.raises(GoogleTokenError, match="too early"):
        decode_google_id_token(token, CERTS, CLIENT_ID, clock_skew=10)
    assert decode_google_id_token(token, CERTS, CLIENT_ID, clock_skew=120)["sub"] == "1234567890"

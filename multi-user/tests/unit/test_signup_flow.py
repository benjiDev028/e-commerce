"""Inscription et connexion : validation des champs, compte désactivé."""
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from pydantic import ValidationError

from app.core.security import hash_password, verify_password
from app.db.schemas.auth import EmailVerificationRequest, ResetPasswordRequest
from app.db.schemas.user import UserCreate, UserSelfUpdate
from app.services.auth_service import AccountDisabled, AuthService, InvalidCredentials

BASE = {"email": "jane@example.com", "password": "motdepasse"}


# ─── Champs d'inscription ────────────────────────────────────────────────────

def test_phone_separators_removed():
    assert UserCreate(**BASE, phone_number="+243 81 234-56.78").phone_number == "+243812345678"
    assert UserCreate(**BASE, phone_number="(081) 234 5678").phone_number == "0812345678"
    assert UserSelfUpdate(phone_number="  ").phone_number is None


def test_phone_letters_rejected():
    with pytest.raises(ValidationError):
        UserCreate(**BASE, phone_number="081abc5678")


def test_names_trimmed_and_limited():
    user = UserCreate(**BASE, first_name="  Jean   Paul ", last_name="")
    assert (user.first_name, user.last_name) == ("Jean Paul", None)
    with pytest.raises(ValidationError):
        UserCreate(**BASE, first_name="x" * 51)


@pytest.mark.parametrize("password", ["é" * 37, "x" * 73, "phrase de passe très longue " * 20])
def test_long_password_accepted_and_fully_checked(password):
    # bcrypt s'arrête à 72 octets : au-delà, tout le mot de passe doit quand même compter
    UserCreate(**{**BASE, "password": password})
    hashed = hash_password(password)
    assert verify_password(password, hashed)
    assert not verify_password(password[:-1] + "!", hashed)


def test_short_password_hash_unchanged():
    # Hashs déjà en base (≤ 72 octets) : vérifiés exactement comme avant
    from passlib.context import CryptContext
    legacy = CryptContext(schemes=["bcrypt"]).hash("motdepasse")
    assert verify_password("motdepasse", legacy)


def test_password_upper_bound():
    with pytest.raises(ValidationError):
        UserCreate(**{**BASE, "password": "x" * 1025})


def test_codes_normalized_to_uppercase():
    assert EmailVerificationRequest(email="jane@example.com", code=" ab12 cd34").code == "AB12CD34"
    assert EmailVerificationRequest(email="jane@example.com").code is None
    assert ResetPasswordRequest(email="jane@example.com", code="ab12cd34", new_password="motdepasse").code == "AB12CD34"


# ─── Connexion ───────────────────────────────────────────────────────────────

def _service(user):
    svc = AuthService.__new__(AuthService)
    svc.users = Mock(get_by_email=AsyncMock(return_value=user))
    svc.tokens = Mock(create=AsyncMock())
    return svc


def _user(active=True):
    return SimpleNamespace(id="u1", email="jane@example.com", role="customer",
                           is_active=active, password_hash=hash_password("motdepasse"))


@pytest.mark.asyncio
async def test_login_disabled_account_refused():
    with pytest.raises(AccountDisabled):
        await _service(_user(active=False)).login("jane@example.com", "motdepasse")


@pytest.mark.asyncio
async def test_login_disabled_account_wrong_password_stays_generic():
    # Sans le bon mot de passe, on ne révèle pas que le compte est désactivé
    with pytest.raises(InvalidCredentials):
        await _service(_user(active=False)).login("jane@example.com", "mauvais-mdp")


@pytest.mark.asyncio
async def test_login_active_account_gets_tokens():
    tokens = await _service(_user()).login("jane@example.com", "motdepasse")
    assert tokens["access_token"] and tokens["refresh_token"]

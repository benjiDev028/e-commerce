"""Suppression d'un compte = anonymisation ; refus pour admin, compte déjà supprimé."""
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.core.account_deletion import DELETED_EMAIL_DOMAIN, deleted_email
from app.db.models.user import UserRole
from app.services.user_service import UserService


def _service(user):
    svc = UserService.__new__(UserService)
    svc.repo = MagicMock(get_by_id=AsyncMock(return_value=user))
    return svc


def test_deleted_email_is_unique_and_never_mailed():
    a, b = uuid4(), uuid4()
    assert deleted_email(a) != deleted_email(b)
    assert deleted_email(a).endswith("@" + DELETED_EMAIL_DOMAIN)


@pytest.mark.asyncio
@pytest.mark.parametrize("user, expected", [
    (SimpleNamespace(deleted_at=datetime.now(timezone.utc), role=UserRole.customer), "déjà supprimé"),
    (SimpleNamespace(deleted_at=None, role=UserRole.admin), "admin"),
])
async def test_refusals(user, expected):
    with pytest.raises(HTTPException) as exc:
        await _service(user).delete_user(uuid4())
    assert exc.value.status_code == 409 and expected in exc.value.detail

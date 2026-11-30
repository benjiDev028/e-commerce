"""Nom de boutique déjà pris : refus clair (409) au lieu d'une erreur 500."""
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.services.tenant_service import TenantService


@pytest.mark.asyncio
async def test_rename_to_taken_name_is_refused():
    service = TenantService.__new__(TenantService)
    service.repo = MagicMock()
    service.repo.get_tenant_by_user_id = AsyncMock(return_value=SimpleNamespace(name="Ma boutique"))
    service.repo.name_taken = AsyncMock(return_value=True)
    with pytest.raises(HTTPException) as exc:
        await service.update_tenant_by_owner(uuid4(), SimpleNamespace(name="NYNA HAM", description=None, categories=None))
    assert exc.value.status_code == 409

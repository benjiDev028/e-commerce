"""Fermeture d'une boutique : refusée tant que de l'argent est dû ou qu'une commande est en cours."""
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import httpx
import pytest
from fastapi import HTTPException

from app.core import closure_client
from app.db.schemas.tenant import TenantUpdateStatus
from app.enums.account_status import AccountStatus
from app.services.admin_service import AdminService

CLEAN_PAY = {"available_amount": "0.00", "pending_amount": "0.00", "currency": "USD", "pending_payouts": 0}
CLEAN_ORDER = {"orders_in_progress": 0, "recently_delivered": 0, "open_refunds": 0}


def _client(pay, order, fail=False):
    async def get(url, headers=None):
        if fail:
            raise httpx.ConnectError("down")
        data = pay if "/payments/" in url else order
        return httpx.Response(200, json=data, request=httpx.Request("GET", url))

    client = Mock(get=AsyncMock(side_effect=get))
    ctx = Mock(__aenter__=AsyncMock(return_value=client), __aexit__=AsyncMock(return_value=False))
    return patch.object(closure_client.httpx, "AsyncClient", return_value=ctx)


@pytest.mark.asyncio
async def test_nothing_due_allows_closure():
    with _client(CLEAN_PAY, CLEAN_ORDER):
        assert await closure_client.closure_blockers(4) == []


@pytest.mark.asyncio
@pytest.mark.parametrize("pay, order, expected", [
    ({**CLEAN_PAY, "available_amount": "45.00"}, CLEAN_ORDER, "45,00 $ à verser au vendeur"),
    ({**CLEAN_PAY, "pending_amount": "12.50"}, CLEAN_ORDER, "12,50 $ pas encore débloqués"),
    ({**CLEAN_PAY, "pending_payouts": 1}, CLEAN_ORDER, "1 demande de versement en cours"),
    (CLEAN_PAY, {**CLEAN_ORDER, "orders_in_progress": 2}, "2 commandes non livrées"),
    (CLEAN_PAY, {**CLEAN_ORDER, "recently_delivered": 1}, "1 commande livrée récemment"),
    (CLEAN_PAY, {**CLEAN_ORDER, "open_refunds": 1}, "1 réclamation ouverte"),
])
async def test_each_blocker(pay, order, expected):
    with _client(pay, order):
        blockers = await closure_client.closure_blockers(4)
    assert len(blockers) == 1 and blockers[0].startswith(expected)


@pytest.mark.asyncio
async def test_service_down_refuses_closure():
    with _client(CLEAN_PAY, CLEAN_ORDER, fail=True):
        with pytest.raises(HTTPException) as exc:
            await closure_client.closure_blockers(4)
    assert exc.value.status_code == 503


def _service(tenant_status="active"):
    svc = AdminService(Mock())
    tenant = SimpleNamespace(id=4, user_id=uuid.uuid4(), status=AccountStatus(tenant_status))
    svc.repo = Mock(get_tenant_by_user_id=AsyncMock(return_value=tenant), update=AsyncMock(side_effect=lambda t: t))
    svc.users = Mock(get_user_contact=AsyncMock(return_value=None))
    return svc, tenant


@pytest.mark.asyncio
async def test_admin_close_refused_with_reasons():
    svc, tenant = _service()
    with patch.object(closure_client, "closure_blockers", AsyncMock(return_value=["45,00 $ à verser au vendeur"])):
        with pytest.raises(HTTPException) as exc:
            await svc.update_tenant_status_by_admin(tenant.user_id, TenantUpdateStatus(status=AccountStatus.deleted))
    assert exc.value.status_code == 409 and "45,00 $" in exc.value.detail
    assert tenant.status == AccountStatus.active
    svc.repo.update.assert_not_awaited()


@pytest.mark.asyncio
async def test_suspension_never_checked():
    svc, tenant = _service()
    check = AsyncMock(return_value=["45,00 $ à verser au vendeur"])
    with patch.object(closure_client, "closure_blockers", check), \
         patch.object(AdminService, "update_tenant_status_by_admin", wraps=svc.update_tenant_status_by_admin):
        try:
            await svc.update_tenant_status_by_admin(tenant.user_id, TenantUpdateStatus(status=AccountStatus.suspended))
        except Exception:
            pass  # TenantRead peut refuser le faux tenant : seul compte l'appel de vérification
    check.assert_not_awaited()
    assert tenant.status == AccountStatus.suspended

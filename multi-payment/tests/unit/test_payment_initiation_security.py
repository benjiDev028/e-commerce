"""Régressions sécurité : le montant d'un paiement vient de la commande, jamais du client."""
from decimal import Decimal
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from app.db.schemas.payment import PaymentInitiateRequest
from app.services import payment_service as ps

OWNER = "11111111-1111-1111-1111-111111111111"


def _snapshot(**over):
    snap = {
        "order_id": str(uuid4()),
        "order_code": "AB12CD34",
        "user_id": OWNER,
        "tenant_id": 7,
        "total": Decimal("500.00"),
        "currency": "USD",
        "status": "PENDING",
        "payment_status": "UNPAID",
    }
    snap.update(over)
    return snap


# ─── authorize_payment_initiation ────────────────────────────────────────────

def test_owner_can_pay_own_order():
    ps.authorize_payment_initiation(_snapshot(), {"user_id": OWNER, "role": "customer"})


def test_other_user_cannot_pay_order():
    with pytest.raises(HTTPException) as exc:
        ps.authorize_payment_initiation(_snapshot(), {"user_id": str(uuid4()), "role": "customer"})
    assert exc.value.status_code == 403


def test_anonymous_cannot_pay_user_order():
    with pytest.raises(HTTPException) as exc:
        ps.authorize_payment_initiation(_snapshot(), None)
    assert exc.value.status_code == 403


def test_guest_order_payable_without_auth():
    ps.authorize_payment_initiation(_snapshot(user_id=None), None)


@pytest.mark.parametrize("status,payment_status", [
    ("CONFIRMED", "UNPAID"),
    ("CANCELLED", "UNPAID"),
    ("PENDING", "PAID"),
])
def test_non_payable_order_rejected(status, payment_status):
    with pytest.raises(HTTPException) as exc:
        ps.authorize_payment_initiation(
            _snapshot(status=status, payment_status=payment_status),
            {"user_id": OWNER, "role": "customer"},
        )
    assert exc.value.status_code == 409


# ─── initiate_payment : montant forcé depuis la commande ─────────────────────

@pytest.mark.asyncio
async def test_initiate_ignores_client_amount(monkeypatch):
    snap = _snapshot()
    monkeypatch.setattr(ps, "fetch_order_payment_snapshot", AsyncMock(return_value=snap))

    service = ps.PaymentService.__new__(ps.PaymentService)
    service.db = Mock(commit=AsyncMock(), rollback=AsyncMock())
    service.repository = Mock(
        get_by_order_id=AsyncMock(return_value=None),
        create=AsyncMock(side_effect=lambda p: p),
        add_event=AsyncMock(),
    )
    service._prepare_delivery = AsyncMock()

    data = PaymentInitiateRequest(
        order_id=snap["order_id"],
        user_id=OWNER,
        tenant_id=999,           # boutique falsifiée
        amount=Decimal("0.01"),  # montant falsifié
        currency="CDF",          # devise falsifiée
        payment_method="MOBILE_MONEY",
        phone_number="0812345678",
        operator="mpesa",
    )
    payment = await service.initiate_payment(data, actor={"user_id": OWNER, "role": "customer"})

    assert payment.amount == Decimal("500.00")
    assert payment.currency == "USD"
    assert payment.tenant_id == 7
    assert payment.user_id == OWNER
    # La suite du flux (lien / MaishaPay) reçoit aussi les valeurs de la commande.
    forwarded = service._prepare_delivery.await_args.args[1]
    assert forwarded.amount == Decimal("500.00")
    assert forwarded.currency == "USD"


@pytest.mark.asyncio
async def test_initiate_rejects_other_users_order(monkeypatch):
    monkeypatch.setattr(ps, "fetch_order_payment_snapshot", AsyncMock(return_value=_snapshot()))
    service = ps.PaymentService.__new__(ps.PaymentService)
    service.repository = Mock(get_by_order_id=AsyncMock(return_value=None))

    data = PaymentInitiateRequest(order_id=uuid4(), payment_method="MOBILE_MONEY")
    with pytest.raises(HTTPException) as exc:
        await service.initiate_payment(data, actor={"user_id": str(uuid4()), "role": "customer"})
    assert exc.value.status_code == 403

"""Réclamations : délai de 7 jours, création, décisions admin, remboursement."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException, UploadFile

from app.core.config import settings
from app.services import refund_service as rs
from app.services.refund_service import (
    RefundService, claim_unavailable_reason, payment_mode, refunded_payment_status,
)

NOW = datetime.now(timezone.utc)
JPEG = b"\xff\xd8\xff\xe0" + b"0" * 100


def _order(status="DELIVERED", delivered_days_ago=2, **over):
    events = []
    if delivered_days_ago is not None:
        events.append(SimpleNamespace(event_type="DELIVERED", created_at=NOW - timedelta(days=delivered_days_ago)))
    data = dict(
        id="o1", tenant_id=7, user_id="u1", status=status, events=events, updated_at=NOW,
        total=Decimal("50.00"), currency="USD", payment_timing="PAY_NOW", payment_method=None,
        payment_status="PAID", cancellation_reason=None,
    )
    data.update(over)
    return SimpleNamespace(**data)


# ── Règles ───────────────────────────────────────────────────────────────────

def test_claim_window_is_7_days():
    assert settings.refund_claim_days == 7
    assert claim_unavailable_reason(_order(delivered_days_ago=6), None) is None
    assert "délai" in claim_unavailable_reason(_order(delivered_days_ago=8), None)


def test_claim_needs_delivery_and_single_request():
    assert "livrée" in claim_unavailable_reason(_order(status="SHIPPED", delivered_days_ago=None), None)
    assert "existe déjà" in claim_unavailable_reason(_order(), SimpleNamespace())


@pytest.mark.parametrize("timing,method,expected", [
    ("PAY_NOW", None, "online"),
    ("PAY_ON_DELIVERY", {"method": "mobile_money"}, "online"),
    ("PAY_ON_DELIVERY", {"method": "card"}, "online"),
    ("PAY_ON_DELIVERY", None, "online"),   # pas d'espèces : toujours via le lien
])
def test_payment_mode(timing, method, expected):
    assert payment_mode(_order(payment_timing=timing, payment_method=method)) == expected


def test_claim_needs_payment():
    """Livrée mais pas encore payée (lien pas utilisé) : rien à rembourser."""
    assert "payée" in claim_unavailable_reason(_order(payment_status="UNPAID"), None)


def test_refunded_payment_status():
    assert refunded_payment_status(Decimal("50"), Decimal("50")) == "REFUNDED"
    assert refunded_payment_status(Decimal("50"), Decimal("20")) == "PART_REFUNDED"


# ── Création par le client ───────────────────────────────────────────────────

def _svc(existing=None):
    db = MagicMock(commit=AsyncMock(), refresh=AsyncMock(), rollback=AsyncMock(), execute=AsyncMock())
    svc = RefundService(db)
    svc.get_by_order = AsyncMock(return_value=existing)
    return svc


def _photo(content=JPEG, name="p.jpg"):
    return UploadFile(file=BytesIO(content), filename=name)


@pytest.mark.asyncio
async def test_customer_request_created_with_photos(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "private_upload_dir", str(tmp_path))
    svc = _svc()
    refund = await svc.create_customer_request(
        _order(), user_id="u1", reason="DAMAGED", message="Le vase est arrivé cassé.", photo_files=[_photo()],
    )
    assert refund.status == "PENDING" and refund.source == "customer"
    assert refund.payment_mode == "online" and refund.order_total == Decimal("50.00")
    assert len(refund.photos) == 1 and (tmp_path / refund.photos[0]).is_file()
    svc.db.add.assert_called_once()


@pytest.mark.asyncio
@pytest.mark.parametrize("kwargs,code", [
    (dict(reason="ORDER_CANCELLED", message="Message assez long"), 422),   # motif réservé au système
    (dict(reason="DAMAGED", message="court"), 422),
])
async def test_customer_request_validation(kwargs, code):
    with pytest.raises(HTTPException) as exc:
        await _svc().create_customer_request(_order(), user_id="u1", photo_files=None, **kwargs)
    assert exc.value.status_code == code


@pytest.mark.asyncio
async def test_customer_request_after_deadline_refused():
    with pytest.raises(HTTPException) as exc:
        await _svc().create_customer_request(
            _order(delivered_days_ago=10), user_id="u1", reason="DAMAGED",
            message="Le vase est arrivé cassé.", photo_files=None,
        )
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_invalid_photo_writes_nothing(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "private_upload_dir", str(tmp_path))
    svc = _svc()
    with pytest.raises(HTTPException) as exc:
        await svc.create_customer_request(
            _order(), user_id="u1", reason="DAMAGED", message="Le vase est arrivé cassé.",
            photo_files=[_photo(), _photo(b"<html>", "x.png")],
        )
    assert exc.value.status_code == 400
    assert not any(tmp_path.rglob("*.*"))
    svc.db.add.assert_not_called()


@pytest.mark.asyncio
async def test_too_many_photos(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "private_upload_dir", str(tmp_path))
    with pytest.raises(HTTPException) as exc:
        await _svc().create_customer_request(
            _order(), user_id="u1", reason="DAMAGED", message="Le vase est arrivé cassé.",
            photo_files=[_photo() for _ in range(4)],
        )
    assert exc.value.status_code == 400


# ── Décisions admin ──────────────────────────────────────────────────────────

def _refund(status="PENDING", amount=None):
    return SimpleNamespace(
        id="r1", order_id="o1", status=status, order_total=Decimal("50.00"), currency="USD",
        amount_approved=amount, admin_note=None, decided_by=None, decided_at=None,
        refund_reference=None, completed_at=None,
    )


@pytest.mark.asyncio
async def test_approve_defaults_to_full_amount():
    svc = _svc()
    svc.get = AsyncMock(return_value=_refund())
    refund = await svc.decide("r1", approve=True, amount=None, note=None, admin_id="a1")
    assert refund.status == "APPROVED" and refund.amount_approved == Decimal("50.00")


@pytest.mark.asyncio
async def test_partial_approval_and_bounds():
    svc = _svc()
    svc.get = AsyncMock(return_value=_refund())
    refund = await svc.decide("r1", approve=True, amount=Decimal("20"), note="Un article sur deux", admin_id="a1")
    assert refund.amount_approved == Decimal("20")
    svc.get = AsyncMock(return_value=_refund())
    with pytest.raises(HTTPException) as exc:
        await svc.decide("r1", approve=True, amount=Decimal("60"), note=None, admin_id="a1")
    assert exc.value.status_code == 422


@pytest.mark.asyncio
async def test_reject_needs_note_and_only_once():
    svc = _svc()
    svc.get = AsyncMock(return_value=_refund())
    with pytest.raises(HTTPException) as exc:
        await svc.decide("r1", approve=False, amount=None, note="  ", admin_id="a1")
    assert exc.value.status_code == 422
    svc.get = AsyncMock(return_value=_refund(status="REJECTED"))
    with pytest.raises(HTTPException) as exc:
        await svc.decide("r1", approve=True, amount=None, note=None, admin_id="a1")
    assert exc.value.status_code == 409


@pytest.mark.asyncio
@pytest.mark.parametrize("amount,expected", [(Decimal("50"), "REFUNDED"), (Decimal("20"), "PART_REFUNDED")])
async def test_complete_marks_order_refunded(amount, expected):
    svc = _svc()
    svc.get = AsyncMock(return_value=_refund(status="APPROVED", amount=amount))
    order = SimpleNamespace(payment_status="PAID")
    svc.db.execute = AsyncMock(return_value=MagicMock(scalar_one=MagicMock(return_value=order)))
    refund = await svc.complete("r1", reference="MP-12345", note=None, admin_id="a1")
    assert refund.status == "COMPLETED" and refund.refund_reference == "MP-12345"
    assert order.payment_status == expected


@pytest.mark.asyncio
async def test_complete_requires_approval_and_reference():
    svc = _svc()
    svc.get = AsyncMock(return_value=_refund(status="PENDING"))
    with pytest.raises(HTTPException) as exc:
        await svc.complete("r1", reference="MP-1", note=None, admin_id="a1")
    assert exc.value.status_code == 409
    svc.get = AsyncMock(return_value=_refund(status="APPROVED", amount=Decimal("50")))
    with pytest.raises(HTTPException) as exc:
        await svc.complete("r1", reference=" ", note=None, admin_id="a1")
    assert exc.value.status_code == 422


# ── Annulée après paiement ───────────────────────────────────────────────────

@pytest.mark.asyncio
async def test_cancellation_refund_only_when_paid():
    svc = _svc()
    assert await svc.ensure_cancellation_refund(_order(status="CANCELLED", payment_status="UNPAID")) is False
    svc.db.execute.assert_not_awaited()
    svc.db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value="r1")))
    assert await svc.ensure_cancellation_refund(_order(status="CANCELLED")) is True
    svc.db.commit.assert_awaited()


# ── E-mails ──────────────────────────────────────────────────────────────────

def test_refund_email_variables():
    refund = SimpleNamespace(
        reason="DAMAGED", message="Cassé", amount_approved=Decimal("20"), order_total=Decimal("50"),
        admin_note="Un article sur deux", refund_reference=None, payment_mode="cash",
    )
    v = rs.refund_email_variables(refund)
    assert v["reason_label"] == "Produit abîmé" and v["refund_amount"] == "20.00"
    assert "is_cash" not in v and v["refund_reference"] == ""


@pytest.mark.asyncio
async def test_customer_and_shop_emailed_on_new_claim(monkeypatch):
    sent = MagicMock(send_order_email=AsyncMock(), send_tenant_email=AsyncMock())
    owner = SimpleNamespace(email="jean@atelier.cd", first_name="Jean", last_name=None)
    fake = MagicMock(notifications=sent, _get_tenant_owner_contact=AsyncMock(return_value=(object(), owner)))
    monkeypatch.setattr("app.services.order_service.OrderService", lambda db: fake)
    refund = SimpleNamespace(id="r1", reason="DAMAGED", message="Cassé", amount_approved=None,
                             order_total=Decimal("50"), admin_note=None, refund_reference=None, payment_mode="online")
    await rs.notify_refund(MagicMock(), refund, _order(), "received")
    assert sent.send_order_email.await_args.kwargs["template_key"] == "refund_request_received"
    assert sent.send_tenant_email.await_args.kwargs["recipient"] == "jean@atelier.cd"


@pytest.mark.asyncio
async def test_email_failure_never_raises(monkeypatch):
    def boom(db):
        raise RuntimeError("notification down")
    monkeypatch.setattr("app.services.order_service.OrderService", boom)
    refund = SimpleNamespace(id="r1", reason="DAMAGED", message=None, amount_approved=None,
                             order_total=Decimal("50"), admin_note=None, refund_reference=None, payment_mode="online")
    await rs.notify_refund(MagicMock(), refund, _order(), "completed")   # ne lève pas

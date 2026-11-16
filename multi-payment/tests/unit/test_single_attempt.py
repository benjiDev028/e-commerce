"""Anti double débit : une seule demande MaishaPay payable à la fois par paiement.

MaishaPay n'annule pas une ancienne demande quand on en crée une nouvelle : on
n'en lance une autre que si les précédentes sont échouées (lookup) ou trop vieilles."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

from app.db.schemas.payment import DeliveryPaymentChoice, PaymentRetryRequest
from app.services import payment_service as ps
from app.services.providers import FAILED, PAID, PENDING, ProviderResult

NOW = datetime.now(timezone.utc)
MM = dict(payment_method="MOBILE_MONEY", phone_number="+243810000111", operator="mpesa")


def _payment(**over):
    data = dict(
        id="p1", order_id="o1", user_id=None, payment_timing="PAY_NOW", status=PENDING,
        amount=Decimal("34.00"), currency="USD", order_code="AB12CD34",
        transaction_reference="pay-p1", provider_reference="mp-1", payment_page_url=None,
        raw_response=None, raw_request=None, payment_link_expires_at=None,
        created_at=NOW - timedelta(minutes=2),
        metadata_={"customer_name": "Jean", "customer_email": "j@d.cd",
                   "last_attempt_at": (NOW - timedelta(minutes=2)).isoformat()},
        **MM,
    )
    data.update(over)
    return SimpleNamespace(**data)


def _service(monkeypatch, payment, lookup):
    svc = ps.PaymentService.__new__(ps.PaymentService)
    svc.db = MagicMock(commit=AsyncMock())
    svc.repository = MagicMock(
        get_by_id=AsyncMock(return_value=payment), get_by_payment_link_token=AsyncMock(return_value=payment),
        lock=AsyncMock(side_effect=lambda p: p), save=AsyncMock(), add_event=AsyncMock(),
    )
    verify = AsyncMock(side_effect=lambda ref: lookup[ref])
    svc.mobile_money = MagicMock(verify=verify, initiate=AsyncMock(return_value=ProviderResult(status=PENDING)))
    svc.card = MagicMock(verify=verify, initiate=AsyncMock(return_value=ProviderResult(
        status=PENDING, provider_reference="mp-2", payment_page_url="https://pay/2")))
    svc._confirm_payment = AsyncMock()
    monkeypatch.setattr(ps, "fetch_order_payment_snapshot", AsyncMock(return_value={"status": "PENDING"}))
    return svc


# ─── Relance (paiement immédiat) ─────────────────────────────────────────────

@pytest.mark.asyncio
async def test_retry_refused_while_previous_request_pending(monkeypatch):
    payment = _payment()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    with pytest.raises(HTTPException) as exc:
        await svc.retry_payment("p1", PaymentRetryRequest(phone_number="+243990000222", operator="airtel"), None)
    assert exc.value.status_code == 409
    assert "111" in exc.value.detail and "deux fois" in exc.value.detail
    svc.repository.lock.assert_awaited_once()            # sous verrou
    svc.mobile_money.initiate.assert_not_awaited()


@pytest.mark.asyncio
async def test_retry_allowed_once_maishapay_says_failed(monkeypatch):
    payment = _payment()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=FAILED)})
    await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert svc.mobile_money.initiate.await_args.kwargs["transaction_reference"] == "pay-p1-2"
    assert payment.metadata_["previous_references"][-1]["ref"] == "pay-p1"


@pytest.mark.asyncio
async def test_unknown_lookup_counts_as_still_open(monkeypatch):
    payment = _payment()
    svc = _service(monkeypatch, payment, {})
    svc.mobile_money.verify = AsyncMock(side_effect=RuntimeError("réseau"))
    svc.card.verify = svc.mobile_money.verify
    with pytest.raises(HTTPException) as exc:
        await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert exc.value.status_code == 409


@pytest.mark.asyncio
async def test_request_stuck_pending_released_after_window(monkeypatch):
    old = (NOW - timedelta(minutes=ps.settings.PAYMENT_ATTEMPT_MAX_OPEN_MINUTES + 1)).isoformat()
    payment = _payment(metadata_={"last_attempt_at": old})
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    await svc.retry_payment("p1", PaymentRetryRequest(), None)
    svc.mobile_money.verify.assert_not_awaited()
    svc.mobile_money.initiate.assert_awaited_once()


@pytest.mark.asyncio
async def test_previous_attempt_paid_confirms_instead_of_new_request(monkeypatch):
    payment = _payment(status=FAILED, transaction_reference="pay-p1-2", metadata_={
        "previous_references": [{"ref": "pay-p1", "method": "MOBILE_MONEY",
                                 "at": (NOW - timedelta(minutes=4)).isoformat()}],
    })
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PAID, provider_reference="800",
                                                                   amount=Decimal("34"), currency="USD")})
    out = await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert out["status"] == PAID
    svc._confirm_payment.assert_awaited_once_with(payment, "800", reference="pay-p1")
    svc.mobile_money.initiate.assert_not_awaited()


@pytest.mark.asyncio
async def test_card_retry_reuses_open_page(monkeypatch):
    payment = _payment(payment_method="CARD", phone_number=None, operator=None,
                       payment_page_url="https://pay/1")
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    out = await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert out == {"status": PENDING, "payment_page_url": "https://pay/1"}
    svc.card.initiate.assert_not_awaited()


# ─── Lien de paiement (à la livraison) ───────────────────────────────────────

def _link(**over):
    return _payment(payment_timing="PAY_ON_DELIVERY",
                    payment_link_expires_at=NOW + timedelta(days=3), **over)


@pytest.mark.asyncio
async def test_link_switch_to_card_blocked_while_push_pending(monkeypatch):
    payment = _link()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    with pytest.raises(HTTPException) as exc:
        await svc.initiate_delivery_payment("tok", DeliveryPaymentChoice(payment_method="CARD", card_type="visa"))
    assert exc.value.status_code == 409
    svc.card.initiate.assert_not_awaited()


@pytest.mark.asyncio
async def test_link_other_number_blocked_while_push_pending(monkeypatch):
    payment = _link()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    with pytest.raises(HTTPException) as exc:
        await svc.initiate_delivery_payment("tok", DeliveryPaymentChoice(
            payment_method="MOBILE_MONEY", phone_number="+243990000222", operator="airtel"))
    assert exc.value.status_code == 409
    svc.mobile_money.initiate.assert_not_awaited()


@pytest.mark.asyncio
async def test_link_same_number_shows_pending_without_new_push(monkeypatch):
    payment = _link()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    out = await svc.initiate_delivery_payment("tok", DeliveryPaymentChoice(
        payment_method="MOBILE_MONEY", phone_number="+243810000111", operator="mpesa"))
    assert out == {"status": PENDING, "payment_method": "MOBILE_MONEY"}
    svc.mobile_money.initiate.assert_not_awaited()


@pytest.mark.asyncio
async def test_link_card_page_from_order_is_reused(monkeypatch):
    # Page carte créée à la commande (UNPAID) : la rouvrir, pas en créer une autre.
    payment = _link(status="UNPAID", payment_method="CARD", payment_page_url="https://pay/1")
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    out = await svc.initiate_delivery_payment("tok", DeliveryPaymentChoice(payment_method="CARD", card_type="visa"))
    assert out["payment_page_url"] == "https://pay/1"
    svc.card.initiate.assert_not_awaited()


# ─── Réconciliation concurrente ──────────────────────────────────────────────

@pytest.mark.asyncio
async def test_reconcile_does_not_fail_a_new_attempt_started_meanwhile(monkeypatch):
    payment = _payment(metadata_={})
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=FAILED)})
    svc._fail_payment = AsyncMock()

    async def relaunched(p):   # une relance a été validée pendant le lookup
        p.transaction_reference = "pay-p1-2"
        p.metadata_ = {"previous_references": [{"ref": "pay-p1"}]}
        return p
    svc.repository.lock = AsyncMock(side_effect=relaunched)

    await svc._maybe_reconcile(payment, force=True)
    svc._fail_payment.assert_not_awaited()
    assert payment.metadata_["previous_references"] == [{"ref": "pay-p1"}]   # pas écrasé


# ─── E-mail au client en cas de double débit ─────────────────────────────────

@pytest.mark.asyncio
async def test_duplicate_charge_emails_customer(monkeypatch):
    sent = AsyncMock()
    monkeypatch.setattr(ps, "publish_notification_request", sent)
    payment = _payment(status=PAID, metadata_={"paid_reference": "pay-p1-2", "customer_email": "j@d.cd",
                                               "customer_name": "Jean"})
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(
        status=PAID, provider_reference="800", amount=Decimal("34"), currency="USD")})
    assert await svc._check_duplicate(svc.mobile_money, payment, "pay-p1") is True
    msg = next(c.args[0] for c in sent.await_args_list if c.args[0]["template_key"] == "payment_duplicate")
    assert msg["recipients"] == {"email": ["j@d.cd"]}
    assert msg["variables"]["amount"] == "34" and msg["variables"]["method"] == "Mobile Money"


@pytest.mark.asyncio
async def test_duplicate_charge_alerts_admins(monkeypatch):
    sent = AsyncMock()
    monkeypatch.setattr(ps, "publish_notification_request", sent)
    monkeypatch.setattr(ps.settings, "ADMIN_ALERT_EMAILS", ["admin@zariha.com"])
    payment = _payment(status=PAID, metadata_={"paid_reference": "pay-p1-2"})   # client sans e-mail
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(
        status=PAID, provider_reference="800", amount=Decimal("34"), currency="USD")})
    await svc._check_duplicate(svc.mobile_money, payment, "pay-p1")
    msg = sent.await_args.args[0]
    assert msg["template_key"] == "admin_duplicate_charge"
    assert msg["recipients"] == {"email": ["admin@zariha.com"]}
    assert msg["variables"]["customer_contact"] == "+243810000111"
    assert msg["variables"]["admin_link"].endswith("/admin/finances")


@pytest.mark.asyncio
async def test_no_admin_alert_without_addresses(monkeypatch):
    sent = AsyncMock()
    monkeypatch.setattr(ps, "publish_notification_request", sent)
    monkeypatch.setattr(ps.settings, "ADMIN_ALERT_EMAILS", [])
    payment = _payment(status=PAID, metadata_={"paid_reference": "pay-p1-2"})
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(
        status=PAID, provider_reference="800", amount=Decimal("34"), currency="USD")})
    await svc._check_duplicate(svc.mobile_money, payment, "pay-p1")
    sent.assert_not_awaited()


# ─── Réponse MaishaPay perdue au lancement (référence enregistrée avant l'appel) ─

import httpx  # noqa: E402

from app.services.maishapay_client import MaishaPayHTTPError  # noqa: E402


def _failed_mm():
    return _payment(status=FAILED, metadata_={"txn_attempt": 2, "customer_email": "j@d.cd"})


@pytest.mark.asyncio
async def test_reference_saved_before_calling_maishapay(monkeypatch):
    payment = _failed_mm()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=FAILED)})

    async def initiate(**kwargs):
        # Au moment de l'appel, la référence est déjà en base (commit fait)
        assert payment.transaction_reference == kwargs["transaction_reference"] == "pay-p1-2"
        assert payment.status == PENDING
        svc.db.commit.assert_awaited()
        return ProviderResult(status=PENDING, provider_reference="mp-9")
    svc.mobile_money.initiate = AsyncMock(side_effect=initiate)

    out = await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert out["status"] == PENDING
    assert payment.provider_reference == "mp-9"
    assert "attempt_unconfirmed" not in payment.metadata_


@pytest.mark.asyncio
async def test_lost_mobile_money_response_keeps_attempt_pending(monkeypatch):
    payment = _failed_mm()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=FAILED)})
    svc.mobile_money.initiate = AsyncMock(side_effect=httpx.ReadTimeout("60s"))

    out = await svc.retry_payment("p1", PaymentRetryRequest(), None)

    assert out["status"] == PENDING                      # « validez si vous recevez la demande »
    assert payment.transaction_reference == "pay-p1-2"   # le callback la retrouvera
    assert payment.metadata_["attempt_unconfirmed"] is True
    assert payment.metadata_["previous_references"][-1]["ref"] == "pay-p1"


@pytest.mark.asyncio
async def test_clear_refusal_restores_previous_state_and_burns_reference(monkeypatch):
    payment = _failed_mm()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=FAILED)})
    svc.mobile_money.initiate = AsyncMock(side_effect=MaishaPayHTTPError("Validation error"))

    with pytest.raises(HTTPException) as exc:
        await svc.retry_payment("p1", PaymentRetryRequest(), None)

    assert exc.value.status_code == 502
    assert (payment.status, payment.transaction_reference) == (FAILED, "pay-p1")
    assert payment.metadata_["txn_attempt"] == 3          # pay-p1-2 jamais réutilisée
    assert "previous_references" not in payment.metadata_


@pytest.mark.asyncio
async def test_lost_card_response_is_not_kept_open(monkeypatch):
    # La page n'a jamais été montrée au client : impayable, on ne bloque rien.
    payment = _payment(status=FAILED, payment_method="CARD", phone_number=None, operator=None,
                       metadata_={"txn_attempt": 2})
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=FAILED)})
    svc.card.initiate = AsyncMock(side_effect=httpx.ReadTimeout("60s"))
    with pytest.raises(HTTPException) as exc:
        await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert exc.value.status_code == 502
    assert (payment.status, payment.transaction_reference) == (FAILED, "pay-p1")


@pytest.mark.asyncio
async def test_callback_during_launch_is_not_overwritten(monkeypatch):
    payment = _failed_mm()
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=FAILED)})
    calls = {"n": 0}

    async def lock(p):
        calls["n"] += 1
        if calls["n"] == 2:          # verrou après l'appel : le callback a confirmé
            p.status = PAID
        return p
    svc.repository.lock = AsyncMock(side_effect=lock)
    await svc.retry_payment("p1", PaymentRetryRequest(), None)
    assert payment.status == PAID


@pytest.mark.asyncio
async def test_unconfirmed_attempt_released_sooner(monkeypatch):
    late = (NOW - timedelta(minutes=ps.settings.PAYMENT_UNCONFIRMED_ATTEMPT_MINUTES + 1)).isoformat()
    payment = _payment(metadata_={"last_attempt_at": late, "attempt_unconfirmed": True})
    svc = _service(monkeypatch, payment, {"pay-p1": ProviderResult(status=PENDING)})
    assert await svc._open_attempt(payment) is None
    svc.mobile_money.verify.assert_not_awaited()


@pytest.mark.asyncio
async def test_payout_request_alerts_admins(monkeypatch):
    """Demande de versement d'un vendeur → alerte admin@ (modèle admin_alert)."""
    from types import SimpleNamespace
    from app.core import events
    from app.services.finance_service import FinanceService

    sent = AsyncMock()
    monkeypatch.setattr(events, "publish_notification_request", sent)
    monkeypatch.setattr(ps.settings, "ADMIN_ALERT_EMAILS", ["admin@zariha.com"])
    payout = SimpleNamespace(id=7, tenant_id=5, amount=Decimal("45.00"), currency="USD", phone_number="+243810000111")
    await FinanceService.__new__(FinanceService)._alert_admins_payout(payout)
    msg = sent.await_args.args[0]
    assert msg["template_key"] == "admin_alert" and msg["recipients"] == {"email": ["admin@zariha.com"]}
    assert "45.00 USD" in msg["variables"]["title"]

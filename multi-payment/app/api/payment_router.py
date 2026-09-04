import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import HTMLResponse, JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.core.dependencies.auth import get_current_user, get_optional_user
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.schemas.payment import (
    PaymentInitiateRequest,
    PaymentListResponse,
    PaymentRead,
)
from app.services.maishapay_client import MaishaPayClient
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/v1/payments", tags=["payments"])
logger = get_logger("payment_router")


@router.post("", response_model=PaymentRead, status_code=status.HTTP_201_CREATED)
async def initiate_payment(
    data: PaymentInitiateRequest,
    actor: dict | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.initiate_payment(data, actor=actor)


@router.get("/me", response_model=PaymentListResponse)
async def list_my_payments(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.list_my_payments(actor=actor, page=page, limit=limit)


@router.get("/order/{order_id}", response_model=PaymentRead)
async def get_payment_by_order(
    order_id: UUID,
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.get_payment_by_order(order_id, actor=actor)


@router.get("/pay/{token}", response_class=HTMLResponse, include_in_schema=False)
async def payment_link_page(
    token: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Lien de paiement public (sans auth) — redirige vers Maishapay Checkout.
    Le client arrive ici depuis l'email de lien de paiement.
    """
    service = PaymentService(db)
    ctx = await service.get_payment_page(token)
    payment = ctx["payment"]

    amount_str = f"{float(payment.amount):.2f}"
    order_ref  = payment.order_code or str(payment.order_id)[-8:].upper()
    days_left  = (
        (payment.payment_link_expires_at - datetime.now(timezone.utc)).days
        if payment.payment_link_expires_at
        else ctx.get("expires_days", 7)
    )

    html = f"""<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <title>Redirection vers MaishaPay\u2026</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>
    body {{
      margin: 0;
      font-family: Arial, Helvetica, sans-serif;
      background: #f6f7f9;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
    }}
    .card {{
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      padding: 40px 32px;
      max-width: 400px;
      width: 94%;
      text-align: center;
    }}
    .spinner {{
      width: 40px;
      height: 40px;
      border: 3px solid #e5e7eb;
      border-top-color: #111827;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin: 0 auto 20px;
    }}
    @keyframes spin {{ to {{ transform: rotate(360deg); }} }}
    h1 {{ font-size: 18px; color: #111827; margin: 0 0 8px; }}
    p  {{ font-size: 13px; color: #6b7280; margin: 0 0 6px; }}
    .amount {{ font-size: 22px; font-weight: 700; color: #111827; margin: 16px 0; }}
    .ref {{ font-size: 12px; color: #9ca3af; font-family: monospace; }}
    button {{
      margin-top: 20px;
      background: #111827;
      color: #fff;
      border: none;
      padding: 12px 28px;
      font-size: 13px;
      cursor: pointer;
      border-radius: 4px;
    }}
  </style>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <h1>Redirection vers MaishaPay\u2026</h1>
    <p>Commande #{order_ref}</p>
    <div class="amount">{amount_str} {payment.currency}</div>
    <p>Vous allez \u00eatre redirig\u00e9 vers la page de paiement s\u00e9curis\u00e9 MaishaPay.</p>
    <form id="payform" method="POST" action="{ctx['checkout_url']}">
      <input type="hidden" name="public_key"            value="{ctx['public_key']}">
      <input type="hidden" name="amount"                value="{amount_str}">
      <input type="hidden" name="currency"              value="{payment.currency}">
      <input type="hidden" name="transaction_reference" value="order-{payment.order_id}">
      <input type="hidden" name="callback_url"          value="{ctx['callback_url']}">
      <input type="hidden" name="return_url"            value="{ctx['return_url']}">
      <input type="hidden" name="mode"                  value="{ctx['gateway_mode']}">
      <input type="hidden" name="chanel"                value="mobile_money">
      <input type="hidden" name="description"           value="Commande #{order_ref}">
      <noscript>
        <button type="submit">Cliquer pour payer</button>
      </noscript>
    </form>
    <p class="ref">Lien s\u00e9curis\u00e9 \u00b7 Expire dans {days_left} jour(s)</p>
  </div>
  <script>
    setTimeout(function() {{
      document.getElementById('payform').submit();
    }}, 1500);
  </script>
</body>
</html>"""

    return HTMLResponse(content=html)


@router.get("/pay/{token}/data", include_in_schema=False)
async def payment_link_data(
    token: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Données JSON pour la page frontend /pay/:token.
    Endpoint public (sans auth) — le frontend récupère ici les infos
    pour auto-soumettre le formulaire MaishaPay Checkout.
    """
    service = PaymentService(db)
    ctx = await service.get_payment_page(token)
    payment = ctx["payment"]
    amount_str = f"{float(payment.amount):.2f}"
    order_ref = payment.order_code or str(payment.order_id)[-8:].upper()
    return {
        "order_ref": order_ref,
        "amount": amount_str,
        "currency": payment.currency,
        "checkout_url": ctx["checkout_url"],
        "public_key": ctx["public_key"],
        "gateway_mode": ctx["gateway_mode"],
        "callback_url": ctx["callback_url"],
        "return_url": ctx["return_url"],
        "transaction_reference": f"order-{payment.order_id}",
        "description": f"Commande #{order_ref}",
    }


@router.get("/{payment_id}", response_model=PaymentRead)
async def get_payment(
    payment_id: UUID,
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.get_payment(payment_id, actor=actor)


@router.post("/webhook/maishapay", status_code=200, include_in_schema=False)
async def maishapay_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Webhook MaishaPay — reçoit les confirmations de paiement asynchrones.
    MaishaPay appelle cette URL quand le statut d'une transaction change.

    La signature HMAC-SHA256 est vérifiée (header X-MaishaPay-Signature)
    pour s'assurer que le callback provient bien de MaishaPay et n'a pas
    été falsifié (empêche de marquer des paiements comme PAID sans paiement réel).
    """
    raw_body = await request.body()

    # Signature HMAC-SHA256 envoyée par MaishaPay dans le header de la requête.
    # (Admettre les variantes courantes de nommage de header pour la robustesse.)
    signature = request.headers.get("X-MaishaPay-Signature") or request.headers.get("X-Signature") or ""

    if not MaishaPayClient().verify_webhook_signature(raw_body, signature):
        logger.warning("SECURITY webhook_maishapay_signature_invalide")
        return JSONResponse(status_code=status.HTTP_401_UNAUTHORIZED, content={"detail": "Signature invalide"})

    try:
        payload = json.loads(raw_body)
    except (json.JSONDecodeError, UnicodeDecodeError) as exc:
        logger.warning("Webhook MaishaPay body invalide: %s", exc)
        return JSONResponse(status_code=status.HTTP_400_BAD_REQUEST, content={"detail": "Body JSON invalide"})

    logger.info("MaishaPay webhook reçu: %s", payload)

    service = PaymentService(db)
    await service.handle_maishapay_webhook(payload)
    return {"ok": True}

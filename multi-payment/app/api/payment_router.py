from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse
from app.core.rate_limit import RateLimit
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.core.config import settings
from app.core.dependencies.auth import get_current_user, get_optional_user
from app.core.logging import get_logger
from app.db.database import get_db
from app.db.schemas.payment import (
    DeliveryPaymentChoice,
    PaymentInitiateRequest,
    PaymentListResponse,
    PaymentRead,
    PaymentRetryRequest,
    PaymentRetryResponse,
    PaymentReturnStatus,
)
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


# ─── Lien de paiement à la livraison (PAY_ON_DELIVERY) ───────────────────────

@router.get("/paiement/{token}", include_in_schema=False)
async def payment_link_data(token: str, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """
    Données publiques du lien de paiement (sans auth) — le client arrive ici
    depuis l'email `{FRONTEND_URL}/paiement/{token}`.
    """
    service = PaymentService(db)
    return await service.get_payment_link_data(token)


# Chaque appel peut envoyer une demande Mobile Money sur un téléphone : limité
@router.post("/paiement/{token}/initiate", include_in_schema=False, dependencies=[Depends(RateLimit(5, 60))])
async def initiate_delivery_payment(
    token: str,
    choice: DeliveryPaymentChoice | None = None,
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    """
    Déclenche le paiement v2 (mobile money) / v3 (carte) au moment du clic.
    Idempotent : un paiement déjà PENDING ne relance pas un push (retry = nouvelle
    transaction_reference suffixée).
    """
    service = PaymentService(db)
    return await service.initiate_delivery_payment(token, choice)


# ─── Callbacks MaishaPay (séparés v2 / v3, sans auth) ────────────────────────

# MaishaPay ajoute parfois un « / » final (…/callback/card/?status=200…). Sans la
# variante avec slash, FastAPI redirige (307) vers une adresse sans le préfixe
# public /api/payment → page 404 pour le client. On accepte donc les deux.
@router.post("/callback/mobile-money", status_code=200, include_in_schema=False)
@router.post("/callback/mobile-money/", status_code=200, include_in_schema=False)
async def mobile_money_callback(request: Request, db: AsyncSession = Depends(get_db)) -> dict[str, bool]:
    """
    Callback Mobile Money **v2** (POST). Body JSON : {data: {transactionReference,
    transactionId, status, …}}. Matche par transaction_reference → confirme
    `payment.completed` si APPROVED.
    """
    try:
        payload = await request.json()
    except ValueError:
        # Corps non JSON (form-urlencoded, vide…) : on tente le formulaire, sinon rien.
        try:
            payload = dict(await request.form())
        except Exception:  # noqa: BLE001
            payload = {}
    logger.info("Callback v2 mobile money reçu")
    service = PaymentService(db)
    await service.handle_mobile_money_callback(payload)
    return {"ok": True}


@router.get("/callback/card", include_in_schema=False)
@router.get("/callback/card/", include_in_schema=False)
async def card_callback(request: Request, db: AsyncSession = Depends(get_db)) -> RedirectResponse:
    """
    Callback Carte **v3** (GET) : ?status=200&description=APPROVED&transactionRefId=…
    Altérable en transit → le service vérifie TOUJOURS le statut réel via Transaction
    Lookup avant de marquer PAID.

    La doc MaishaPay ne prévoit pas de returnUrl : c'est le navigateur du client qui
    arrive ici à la fin du paiement. On le renvoie vers la page de résultat du site
    (un appel serveur à serveur ignore simplement la redirection).
    """
    params = dict(request.query_params)
    logger.info("Callback v3 carte reçu params=%s", params)
    payment = await PaymentService(db).handle_card_callback(params)
    target = (
        f"{settings.FRONTEND_URL}/paiement/retour/{payment.id}" if payment else settings.FRONTEND_URL
    )
    return RedirectResponse(target, status_code=status.HTTP_303_SEE_OTHER)


@router.get("/return/{payment_id}", response_model=PaymentReturnStatus)
async def payment_return_status(payment_id: UUID, db: AsyncSession = Depends(get_db)):
    """Page de retour après MaishaPay (client connecté ou invité)."""
    payment = await PaymentService(db).get_return_status(payment_id)
    return PaymentReturnStatus(
        payment_id=payment.id,
        status=payment.status,
        payment_method=payment.payment_method,
        order_code=payment.order_code,
        amount=payment.amount,
        currency=payment.currency,
    )


@router.post("/order/{order_id}/retry", response_model=PaymentRetryResponse, dependencies=[Depends(RateLimit(5, 60))])
async def retry_order_payment(
    order_id: UUID,
    data: PaymentRetryRequest | None = None,
    actor: dict | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Variante par commande : le checkout ne connaît pas toujours l'id du paiement
    (échec du fournisseur au lancement)."""
    service = PaymentService(db)
    payment = await service.repository.get_by_order_id(str(order_id))
    if not payment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
    return await service.retry_payment(payment.id, data or PaymentRetryRequest(), actor)


@router.post("/{payment_id}/retry", response_model=PaymentRetryResponse, dependencies=[Depends(RateLimit(5, 60))])
async def retry_payment(
    payment_id: UUID,
    data: PaymentRetryRequest | None = None,
    actor: dict | None = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Nouvelle tentative d'un paiement immédiat (client connecté ou invité)."""
    return await PaymentService(db).retry_payment(payment_id, data or PaymentRetryRequest(), actor)


@router.get("/{payment_id}", response_model=PaymentRead)
async def get_payment(
    payment_id: UUID,
    actor: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = PaymentService(db)
    return await service.get_payment(payment_id, actor=actor)
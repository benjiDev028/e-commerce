from datetime import datetime, timedelta, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.events import publish_event
from app.core.logging import get_logger
from app.db.models.payment import Payment
from app.db.schemas.payment import (
    PaymentInitiateRequest,
    PaymentListItem,
    PaymentListResponse,
)
from app.repositories.payment_repository import PaymentRepository
from app.services.flutterwave_client import FlutterwaveClient

logger = get_logger("payment_service")

# Normalisation des méthodes de paiement frontend → valeurs DB
_METHOD_MAP = {
    "mobile_money": "MOBILE_MONEY",
    "MOBILE_MONEY": "MOBILE_MONEY",
    "card":         "CARD",
    "CARD":         "CARD",
}

# Statuts Flutterwave → statuts internes
_FLW_STATUS_MAP = {
    "successful": "PAID",
    "success":    "PAID",
    "failed":     "FAILED",
    "cancelled":  "FAILED",
}


class PaymentService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = PaymentRepository(db)
        self.flutterwave = FlutterwaveClient()

    # ─── Initiation ───────────────────────────────────────────────────────────

    async def initiate_payment(
        self,
        data: PaymentInitiateRequest,
        actor: dict | None = None,
    ) -> Payment:
        existing = await self.repository.get_by_order_id(str(data.order_id))
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Un paiement existe déjà pour cette commande",
            )

        payment_method = _METHOD_MAP.get(data.payment_method, "MOBILE_MONEY")
        payment_timing = (
            data.payment_timing
            if data.payment_timing in ("PAY_NOW", "PAY_ON_DELIVERY")
            else "PAY_ON_DELIVERY"
        )

        expires_at = None
        if payment_timing == "PAY_NOW":
            expires_at = datetime.now(timezone.utc) + timedelta(
                minutes=settings.PAYMENT_EXPIRY_MINUTES
            )

        payment = Payment(
            order_id=str(data.order_id),
            user_id=str(data.user_id) if data.user_id else None,
            tenant_id=data.tenant_id,
            amount=data.amount,
            currency=data.currency.upper(),
            payment_method=payment_method,
            payment_timing=payment_timing,
            status="UNPAID",
            phone_number=data.phone_number,
            operator=data.operator,
            expires_at=expires_at,
        )

        try:
            async with self.db.begin():
                created = await self.repository.create(payment)
                await self.repository.add_event(created.id, "payment.created")
        except SQLAlchemyError as exc:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="La création du paiement a échoué",
            ) from exc

        if payment_timing == "PAY_NOW":
            await self._initiate_provider(created, data)

        return created

    # ─── Lecture ──────────────────────────────────────────────────────────────

    async def get_payment(self, payment_id: UUID, actor: dict) -> Payment:
        payment = await self.repository.get_by_id(str(payment_id))
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
        self._check_access(payment, actor)
        return payment

    async def get_payment_by_order(self, order_id: UUID, actor: dict) -> Payment:
        payment = await self.repository.get_by_order_id(str(order_id))
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
        self._check_access(payment, actor)
        return payment

    async def list_my_payments(
        self, actor: dict, page: int = 1, limit: int = 20
    ) -> PaymentListResponse:
        user_id = str(actor["user_id"])
        offset = (page - 1) * limit
        total = await self.repository.count_by_user(user_id)
        payments = await self.repository.list_by_user(user_id, limit=limit, offset=offset)
        return PaymentListResponse(
            data=[PaymentListItem.model_validate(p) for p in payments],
            total=total,
            page=page,
            limit=limit,
        )

    # ─── Webhook Flutterwave ──────────────────────────────────────────────────

    async def handle_webhook(self, payload: dict) -> dict:
        event_type = payload.get("event", "")
        data = payload.get("data", {})
        tx_ref = data.get("tx_ref", "")

        if not tx_ref.startswith("order-"):
            logger.debug(f"Webhook ignoré — tx_ref={tx_ref}")
            return {"status": "ignored"}

        order_id = tx_ref.removeprefix("order-")
        payment = await self.repository.get_by_order_id(order_id)
        if not payment:
            logger.warning(f"Webhook: paiement introuvable order_id={order_id}")
            return {"status": "not_found"}

        flw_status = data.get("status", "")
        new_status = _FLW_STATUS_MAP.get(flw_status)

        if new_status and payment.status not in ("PAID", "FAILED", "EXPIRED"):
            async with self.db.begin():
                await self.repository.update_status(payment, new_status)
                await self.repository.add_event(
                    payment.id,
                    f"webhook.{event_type}",
                    {"flw_status": flw_status, "tx_ref": tx_ref},
                )

            pub_event = "payment.completed" if new_status == "PAID" else "payment.failed"
            await publish_event(pub_event, {
                "order_id": order_id,
                "payment_id": payment.id,
                "amount": str(payment.amount),
                "currency": payment.currency,
            })
            logger.info(f"Webhook traité order_id={order_id} new_status={new_status}")

        return {"status": "ok"}

    # ─── Internals ────────────────────────────────────────────────────────────

    async def _initiate_provider(
        self, payment: Payment, data: PaymentInitiateRequest
    ) -> None:
        try:
            if payment.payment_method == "MOBILE_MONEY" and data.phone_number:
                result = await self.flutterwave.initiate_mobile_money(
                    amount=data.amount,
                    currency=data.currency.upper(),
                    phone=data.phone_number,
                    operator=data.operator or "mtn",
                    order_id=payment.order_id,
                )
                async with self.db.begin():
                    payment.provider_reference = result.get("provider_reference")
                    payment.status = result.get("status", "PENDING")
                    await self.repository.save(payment)

            elif payment.payment_method == "CARD":
                async with self.db.begin():
                    payment.status = "PENDING"
                    await self.repository.save(payment)

        except Exception as exc:
            logger.error(
                f"Initiation provider échouée order_id={payment.order_id}: {exc}"
            )
            # Non bloquant — le paiement reste UNPAID, user peut relancer

    def _check_access(self, payment: Payment, actor: dict) -> None:
        role = actor.get("role")
        if role == "admin":
            return
        user_id = str(actor.get("user_id", ""))
        if payment.user_id and payment.user_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Accès refusé",
            )

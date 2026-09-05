import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.events import publish_event, publish_notification_request
from app.core.logging import get_logger
from app.db.models.payment import Payment
from app.db.schemas.payment import (
    PaymentInitiateRequest,
    PaymentListItem,
    PaymentListResponse,
)
from app.repositories.payment_repository import PaymentRepository
from app.services.maishapay_client import MaishaPayClient

logger = get_logger("payment_service")

# Normalisation des méthodes de paiement frontend → valeurs DB
_METHOD_MAP = {
    "mobile_money": "MOBILE_MONEY",
    "MOBILE_MONEY": "MOBILE_MONEY",
    "card":         "CARD",
    "CARD":         "CARD",
}


class PaymentService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = PaymentRepository(db)
        self.maishapay = MaishaPayClient()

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
            provider="maishapay",
            phone_number=data.phone_number,
            operator=data.operator,
            expires_at=expires_at,
            order_code=data.order_code,
            # F9 : le webhook MaishaPay confirmant un paiement ne reçoit pas
            # l'email du client — on le mémorise ici pour la notification
            # de confirmation lors du callback.
            metadata_={
                "customer_email": data.customer_email,
                "customer_name": data.customer_name,
            } if (data.customer_email or data.customer_name) else None,
        )

        try:
            created = await self.repository.create(payment)
            await self.repository.add_event(created.id, "payment.created")
            await self.db.commit()
        except SQLAlchemyError as exc:
            await self.db.rollback()
            logger.error("Erreur DB création paiement order_id=%s: %s", data.order_id, exc)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="La création du paiement a échoué",
            ) from exc

        # MaishaPay v1.0 est synchrone : on obtient le statut final immédiatement
        if payment_timing == "PAY_NOW":
            await self._initiate_provider(created, data)

        # PAY_ON_DELIVERY : génère un lien de paiement et envoie par email (non bloquant)
        if payment_timing == "PAY_ON_DELIVERY" and data.customer_email:
            try:
                await self._generate_payment_link(created, data)
            except Exception as exc:
                logger.error(
                    "Génération lien paiement échouée order_id=%s: %s",
                    data.order_id, exc,
                )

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

    # ─── Internals ────────────────────────────────────────────────────────────

    async def _initiate_provider(
        self, payment: Payment, data: PaymentInitiateRequest
    ) -> None:
        """
        Appel synchrone MaishaPay v1.0 — la connexion reste ouverte jusqu'à
        la réponse finale (APPROVED / DECLINED / PENDING).
        """
        try:
            if payment.payment_method == "MOBILE_MONEY" and data.phone_number:
                result = await self.maishapay.initiate_mobile_money(
                    amount=data.amount,
                    currency=data.currency.upper(),
                    phone=data.phone_number,
                    operator=data.operator or "mpesa",
                    transaction_reference=f"order-{payment.order_id}",
                )
                new_status = result["status"]   # PAID | PENDING
                provider_ref = result.get("provider_reference")

                async with self.db.begin():
                    payment.provider_reference = provider_ref
                    payment.status = new_status
                    if new_status == "PAID":
                        payment.paid_at = datetime.now(timezone.utc)
                    await self.repository.save(payment)
                    await self.repository.add_event(
                        payment.id,
                        f"payment.{new_status.lower()}",
                        {"provider_reference": provider_ref},
                    )

                pub_event = "payment.completed" if new_status == "PAID" else "payment.pending"
                await publish_event(pub_event, {
                    "order_id": payment.order_id,
                    "payment_id": payment.id,
                    "amount": str(payment.amount),
                    "currency": payment.currency,
                })

                if new_status == "PAID" and data.customer_email:
                    await publish_notification_request({
                        "event_type": "payment.confirmed",
                        "template_key": "payment_confirmed",
                        "locale": "fr",
                        "channels": ["email"],
                        "recipients": {"email": [data.customer_email]},
                        "variables": {
                            "customer_name": data.customer_name or "Client",
                            "order_number": data.order_code or str(payment.order_id)[-8:].upper(),
                            "amount": str(payment.amount),
                            "currency": payment.currency,
                            "operator": data.operator or "",
                        },
                    })

            elif payment.payment_method == "CARD":
                async with self.db.begin():
                    payment.status = "PENDING"
                    await self.repository.save(payment)

        except RuntimeError as exc:
            # MaishaPay a retourné DECLINED — on marque FAILED
            logger.warning("MaishaPay DECLINED order_id=%s: %s", payment.order_id, exc)
            async with self.db.begin():
                payment.status = "FAILED"
                await self.repository.save(payment)
                await self.repository.add_event(payment.id, "payment.failed", {"reason": str(exc)})
            await publish_event("payment.failed", {
                "order_id": payment.order_id,
                "payment_id": payment.id,
            })
            if data.customer_email:
                await publish_notification_request({
                    "event_type": "payment.failed",
                    "template_key": "payment_failed",
                    "locale": "fr",
                    "channels": ["email"],
                    "recipients": {"email": [data.customer_email]},
                    "variables": {
                        "customer_name": data.customer_name or "Client",
                        "order_number": data.order_code or str(payment.order_id)[-8:].upper(),
                        "amount": str(payment.amount),
                        "currency": payment.currency,
                    },
                })

        except Exception as exc:
            logger.error("Initiation MaishaPay échouée order_id=%s: %s", payment.order_id, exc)
            # Non bloquant — le paiement reste UNPAID, user peut relancer

    # ─── Webhook MaishaPay ────────────────────────────────────────────────────

    async def handle_maishapay_webhook(self, payload: dict) -> None:
        """
        Traite un callback MaishaPay.
        Logue le payload brut pour inspection, puis met à jour le statut
        si le paiement est confirmé (APPROVED).
        """
        # MaishaPay envoie le résultat dans data{} ou à la racine selon leur version
        data = payload.get("data") or payload
        mp_status     = data.get("status", "")
        tx_id         = str(data.get("transactionId") or "")
        reference     = data.get("transactionReference") or data.get("reference") or ""

        logger.info(
            "Webhook MaishaPay mp_status=%s tx_id=%s reference=%s",
            mp_status, tx_id, reference,
        )

        if not reference:
            logger.warning("Webhook MaishaPay sans référence — ignoré")
            return

        # reference = "order-{order_id}"
        order_id = reference.removeprefix("order-")
        payment = await self.repository.get_by_order_id(order_id)
        if not payment:
            logger.warning("Webhook MaishaPay order_id=%s introuvable", order_id)
            return

        if mp_status == "APPROVED" and payment.status in ("PENDING", "UNPAID"):
            payment.provider_reference = tx_id or payment.provider_reference
            payment.status = "PAID"
            payment.paid_at = datetime.now(timezone.utc)
            await self.db.commit()
            logger.info("Paiement confirmé via webhook order_id=%s", order_id)
            await publish_event("payment.completed", {
                "order_id": order_id,
                "payment_id": str(payment.id),
                "amount": str(payment.amount),
                "currency": payment.currency,
            })
            # F9 : notifier le client par email (absent auparavant). La confirmation
            # via webhook survient souvent pour les liens PAY_ON_DELIVERY, où
            # l'initiate ne pré-notifie pas (lien envoyé plus tôt).
            meta = getattr(payment, "metadata_", None) or {}
            customer_email = meta.get("customer_email")
            customer_name  = meta.get("customer_name") or "Client"
            if customer_email:
                await publish_notification_request({
                    "event_type": "payment.confirmed",
                    "template_key": "payment_confirmed",
                    "locale": "fr",
                    "channels": ["email"],
                    "recipients": {"email": [customer_email]},
                    "variables": {
                        "customer_name": customer_name,
                        "order_number": (payment.order_code or order_id[-8:].upper()),
                        "amount": str(payment.amount),
                        "currency": payment.currency,
                        "operator": payment.operator or "",
                    },
                })

    # ─── Payment link ─────────────────────────────────────────────────────────

    async def _generate_payment_link(
        self, payment: Payment, data: PaymentInitiateRequest
    ) -> None:
        """
        Génère un token de lien de paiement pour PAY_ON_DELIVERY,
        le stocke en DB et envoie l'email au client + à l'owner de la boutique.
        """
        token = secrets.token_urlsafe(32)
        expires_at = datetime.now(timezone.utc) + timedelta(days=settings.PAYMENT_LINK_EXPIRY_DAYS)

        async with self.db.begin():
            payment.payment_link_token = token
            payment.payment_link_expires_at = expires_at
            await self.repository.save(payment)
            await self.repository.add_event(
                payment.id,
                "payment.link_created",
                {"customer_email": data.customer_email},
            )

        pay_url = f"{settings.FRONTEND_URL}/pay/{token}"
        order_ref = data.order_code or str(payment.order_id)[-8:].upper()
        customer_name = data.customer_name or "Client"

        common_variables = {
            "customer_name": customer_name,
            "order_number": order_ref,
            "order_id": str(payment.order_id),
            "amount": str(payment.amount),
            "currency": payment.currency,
            "payment_link": pay_url,
            "expires_days": settings.PAYMENT_LINK_EXPIRY_DAYS,
        }

        # Email client
        await publish_notification_request({
            "event_type": "payment.link_created",
            "template_key": "payment_link",
            "locale": "fr",
            "channels": ["email"],
            "recipients": {"email": [data.customer_email]},
            "variables": common_variables,
        })

        # Email owner de la boutique
        owner_email = await self._fetch_owner_email(data.tenant_id)
        if owner_email:
            await publish_notification_request({
                "event_type": "payment.link_owner_notification",
                "template_key": "payment_link_owner",
                "locale": "fr",
                "channels": ["email"],
                "recipients": {"email": [owner_email]},
                "variables": common_variables,
            })
            logger.info(
                "Notification owner envoyée order_id=%s owner_email=%s",
                payment.order_id, owner_email,
            )
        else:
            logger.warning(
                "Owner email introuvable pour tenant_id=%s — notification owner ignorée",
                data.tenant_id,
            )

        logger.info(
            "Lien de paiement généré order_id=%s customer_email=%s expires_at=%s",
            payment.order_id, data.customer_email, expires_at.date(),
        )

    async def _fetch_owner_email(self, tenant_id: int) -> str | None:
        """Récupère l'email de l'owner via le service tenant (non bloquant)."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    f"{settings.TENANT_URL}/tenants/{tenant_id}/notification-contact"
                )
                if resp.status_code == 200:
                    return resp.json().get("owner_email")
        except Exception as exc:
            logger.warning(
                "Impossible de récupérer l'email owner tenant_id=%s: %s",
                tenant_id, exc,
            )
        return None

    async def get_payment_page(self, token: str) -> dict:
        """
        Vérifie le token, enregistre l'accès, retourne les données pour
        construire la page de redirection vers Maishapay Checkout.
        """
        from sqlalchemy import select
        result = await self.db.execute(
            select(Payment).where(Payment.payment_link_token == token)
        )
        payment = result.scalar_one_or_none()

        if not payment:
            raise HTTPException(status_code=404, detail="Lien de paiement invalide")

        if payment.payment_link_expires_at and datetime.now(timezone.utc) > payment.payment_link_expires_at:
            raise HTTPException(status_code=410, detail="Lien de paiement expiré")

        if payment.status in ("PAID", "FAILED", "EXPIRED"):
            raise HTTPException(
                status_code=409,
                detail=f"Ce paiement est déjà {payment.status.lower()}",
            )

        # Enregistrer l'accès (première fois seulement)
        if not payment.payment_link_accessed_at:
            payment.payment_link_accessed_at = datetime.now(timezone.utc)
            await self.db.commit()

        return {
            "payment": payment,
            "checkout_url": settings.MAISHAPAY_CHECKOUT_URL,
            "public_key": settings.MAISHAPAY_PUBLIC_KEY,
            "gateway_mode": settings.MAISHAPAY_GATEWAY_MODE,
            "callback_url": f"{settings.PAYMENT_LINK_BASE_URL}/v1/payments/webhook/maishapay",
            "return_url": f"{settings.FRONTEND_URL}/orders",
        }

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

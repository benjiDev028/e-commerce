"""Réclamations et remboursements.

- Le client signale un problème pendant REFUND_CLAIM_DAYS après la livraison
  (demande PENDING, une seule par commande) ; l'admin accorde (montant total ou
  partiel) ou refuse.
- Commande payée puis annulée (boutique, admin, paiement arrivé après expiration) :
  demande créée directement APPROVED pour le montant total.
- L'admin rend l'argent (MaishaPay, ou la boutique en espèces) puis marque la
  demande COMPLETED : la commande passe REFUNDED / PART_REFUNDED.
- La part du vendeur est gérée par le service payment, qui lit l'état de la
  demande dans le snapshot interne de la commande (gel, annulation, réduction).
"""
import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Any

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import logger
from app.core.private_storage import read_photos, save_photos
from app.db.models.order import Order
from app.db.models.refund_request import RefundRequest

REASON_LABELS = {
    "NOT_RECEIVED": "Produit non reçu",
    "DAMAGED": "Produit abîmé",
    "NOT_AS_DESCRIBED": "Non conforme à la description",
    "OTHER": "Autre problème",
    "ORDER_CANCELLED": "Commande annulée après paiement",
}
CUSTOMER_REASONS = {"NOT_RECEIVED", "DAMAGED", "NOT_AS_DESCRIBED", "OTHER"}
OPEN_STATUSES = ("PENDING", "APPROVED")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def delivered_at(order: Order) -> datetime | None:
    """Date de l'événement DELIVERED (repli : dernière mise à jour si livrée)."""
    dates = [e.created_at for e in (order.events or []) if e.event_type == "DELIVERED" and e.created_at]
    if dates:
        return max(dates)
    return order.updated_at if order.status == "DELIVERED" else None


def claim_deadline(order: Order) -> datetime | None:
    delivered = delivered_at(order)
    return delivered + timedelta(days=settings.refund_claim_days) if delivered else None


def payment_mode(order: Order) -> str:
    """Toujours « online » : tout paiement passe par MaishaPay (Mobile Money ou
    carte), y compris « à la livraison » via le lien. Il n'y a pas d'espèces.
    La colonne reste pour les anciennes demandes."""
    return "online"


def claim_unavailable_reason(order: Order, existing: RefundRequest | None, now: datetime | None = None) -> str | None:
    """None si le client peut ouvrir une réclamation, sinon la raison (affichable)."""
    if existing is not None:
        return "Une demande existe déjà pour cette commande."
    if order.status != "DELIVERED":
        return "Une réclamation est possible une fois la commande livrée."
    if order.payment_status != "PAID":
        return "Une réclamation est possible une fois la commande payée."
    deadline = claim_deadline(order)
    if deadline is None or (now or utc_now()) > deadline:
        return f"Le délai de réclamation ({settings.refund_claim_days} jours après la livraison) est dépassé."
    return None


def refunded_payment_status(order_total: Decimal, amount: Decimal) -> str:
    return "REFUNDED" if amount >= order_total else "PART_REFUNDED"


class RefundService:
    def __init__(self, db: AsyncSession):
        self.db = db

    # ── Lecture ──────────────────────────────────────────────────────────────

    async def get_by_order(self, order_id: str) -> RefundRequest | None:
        return (await self.db.execute(
            select(RefundRequest).where(RefundRequest.order_id == str(order_id))
        )).scalar_one_or_none()

    async def get(self, refund_id: str, *, lock: bool = False) -> RefundRequest:
        stmt = select(RefundRequest).where(RefundRequest.id == str(refund_id))
        if lock:
            stmt = stmt.with_for_update()
        refund = (await self.db.execute(stmt)).scalar_one_or_none()
        if refund is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Demande introuvable.")
        return refund

    async def list_requests(
        self, *, status_filter: str | None = None, tenant_id: int | None = None,
        date_from: date | None = None, date_to: date | None = None,
        page: int = 1, limit: int = 20,
    ) -> tuple[list[tuple[RefundRequest, Order]], int]:
        conditions = []
        if status_filter:
            conditions.append(RefundRequest.status == status_filter)
        if tenant_id is not None:
            conditions.append(RefundRequest.tenant_id == tenant_id)
        if date_from is not None:
            conditions.append(RefundRequest.created_at >= datetime.combine(date_from, time.min, tzinfo=timezone.utc))
        if date_to is not None:
            conditions.append(RefundRequest.created_at <= datetime.combine(date_to, time.max, tzinfo=timezone.utc))
        total = (await self.db.execute(
            select(func.count(RefundRequest.id)).where(*conditions)
        )).scalar_one()
        rows = (await self.db.execute(
            select(RefundRequest, Order)
            .join(Order, Order.id == RefundRequest.order_id)
            .where(*conditions)
            .order_by(RefundRequest.created_at.desc())
            .limit(limit).offset((page - 1) * limit)
        )).all()
        return [(r, o) for r, o in rows], int(total)

    async def count_by_status(self) -> dict[str, int]:
        rows = await self.db.execute(
            select(RefundRequest.status, func.count(RefundRequest.id)).group_by(RefundRequest.status)
        )
        return {s: int(n) for s, n in rows.all()}

    # ── Création ─────────────────────────────────────────────────────────────

    async def create_customer_request(
        self, order: Order, *, user_id: str | None, reason: str, message: str | None,
        photo_files: list[UploadFile] | None,
    ) -> RefundRequest:
        if reason not in CUSTOMER_REASONS:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Choisissez le motif de votre réclamation.")
        message = (message or "").strip()
        if len(message) < 10:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Décrivez le problème en quelques mots (10 caractères minimum).")
        if len(message) > 2000:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Message trop long (2000 caractères maximum).")

        existing = await self.get_by_order(order.id)
        unavailable = claim_unavailable_reason(order, existing)
        if unavailable:
            raise HTTPException(status.HTTP_409_CONFLICT, detail=unavailable)

        photos = await read_photos(photo_files)       # validées avant toute écriture
        refund = RefundRequest(
            order_id=order.id,
            tenant_id=order.tenant_id,
            user_id=user_id or order.user_id,
            source="customer",
            reason=reason,
            message=message,
            photos=save_photos(order.id, photos),
            order_total=order.total,
            currency=order.currency,
            payment_mode=payment_mode(order),
            status="PENDING",
        )
        self.db.add(refund)
        try:
            await self.db.commit()
        except IntegrityError as exc:                 # double envoi simultané
            await self.db.rollback()
            raise HTTPException(status.HTTP_409_CONFLICT, detail="Une demande existe déjà pour cette commande.") from exc
        await self.db.refresh(refund)
        logger.info("réclamation ouverte order_id=%s reason=%s", order.id, reason)
        return refund

    async def ensure_cancellation_refund(self, order: Order) -> bool:
        """Commande annulée alors qu'elle est payée : remboursement accordé d'office
        (montant total). Idempotent (une demande par commande). True si créée."""
        if order.status != "CANCELLED" or order.payment_status != "PAID":
            return False
        result = await self.db.execute(
            insert(RefundRequest)
            .values(
                id=str(uuid.uuid4()),
                order_id=order.id,
                tenant_id=order.tenant_id,
                user_id=order.user_id,
                source="system",
                reason="ORDER_CANCELLED",
                message=order.cancellation_reason,
                photos=[],
                order_total=order.total,
                currency=order.currency,
                payment_mode=payment_mode(order),
                status="APPROVED",
                amount_approved=order.total,
                decided_at=utc_now(),
                created_at=utc_now(),
                updated_at=utc_now(),
            )
            .on_conflict_do_nothing(index_elements=["order_id"])
            .returning(RefundRequest.id)
        )
        created = result.scalar_one_or_none() is not None
        await self.db.commit()
        if created:
            logger.warning("remboursement requis (annulée après paiement) order_id=%s %s %s",
                           order.id, order.total, order.currency)
        return created

    # ── Décisions admin ──────────────────────────────────────────────────────

    async def decide(
        self, refund_id: str, *, approve: bool, amount: Decimal | None, note: str | None, admin_id: str,
    ) -> RefundRequest:
        refund = await self.get(refund_id, lock=True)
        if refund.status != "PENDING":
            raise HTTPException(status.HTTP_409_CONFLICT, detail="Cette demande a déjà été traitée.")
        note = (note or "").strip() or None
        if approve:
            amount = Decimal(str(amount)) if amount is not None else Decimal(str(refund.order_total))
            if amount <= 0 or amount > Decimal(str(refund.order_total)):
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Montant invalide : entre 0 et {refund.order_total} {refund.currency}.",
                )
            refund.status, refund.amount_approved = "APPROVED", amount
        else:
            if not note:
                raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Expliquez au client pourquoi la demande est refusée.")
            refund.status = "REJECTED"
        refund.admin_note = note
        refund.decided_by = str(admin_id)
        refund.decided_at = utc_now()
        await self.db.commit()
        await self.db.refresh(refund)
        logger.info("réclamation %s order_id=%s amount=%s", refund.status, refund.order_id, refund.amount_approved)
        return refund

    async def complete(self, refund_id: str, *, reference: str, note: str | None, admin_id: str) -> RefundRequest:
        refund = await self.get(refund_id, lock=True)
        if refund.status != "APPROVED":
            raise HTTPException(status.HTTP_409_CONFLICT, detail="Seule une demande accordée peut être marquée remboursée.")
        reference = (reference or "").strip()
        if not reference:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Indiquez la référence du remboursement.")
        order = (await self.db.execute(
            select(Order).where(Order.id == refund.order_id).with_for_update()
        )).scalar_one()
        refund.status = "COMPLETED"
        refund.refund_reference = reference[:255]
        if note and note.strip():
            refund.admin_note = note.strip()
        refund.completed_at = utc_now()
        refund.decided_by = refund.decided_by or str(admin_id)
        order.payment_status = refunded_payment_status(
            Decimal(str(refund.order_total)), Decimal(str(refund.amount_approved))
        )
        await self.db.commit()
        await self.db.refresh(refund)
        logger.info("remboursement effectué order_id=%s ref=%s", refund.order_id, reference)
        return refund

    async def add_seller_comment(self, refund_id: str, *, tenant_id: int, comment: str) -> RefundRequest:
        refund = await self.get(refund_id, lock=True)
        if refund.tenant_id != tenant_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Cette demande ne concerne pas votre boutique.")
        comment = (comment or "").strip()
        if not comment:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Votre commentaire est vide.")
        refund.seller_comment = comment[:2000]
        await self.db.commit()
        await self.db.refresh(refund)
        return refund


def to_read(refund: RefundRequest, order: Order | Any, *, internal: bool) -> dict:
    """Vue d'une demande. internal=True (admin, boutique) : commentaire du vendeur
    et coordonnées du client inclus."""
    data = {
        "id": refund.id,
        "order_id": refund.order_id,
        "order_code": getattr(order, "order_code", None),
        "tenant_id": refund.tenant_id,
        "tenant_name": getattr(order, "tenant_name_snapshot", None),
        "source": refund.source,
        "reason": refund.reason,
        "reason_label": REASON_LABELS.get(refund.reason, refund.reason),
        "message": refund.message,
        "photo_count": len(refund.photos or []),
        "order_total": refund.order_total,
        "currency": refund.currency,
        "payment_mode": refund.payment_mode,
        "status": refund.status,
        "amount_approved": refund.amount_approved,
        "admin_note": refund.admin_note,
        "refund_reference": refund.refund_reference,
        "created_at": refund.created_at,
        "decided_at": refund.decided_at,
        "completed_at": refund.completed_at,
    }
    if internal:
        snapshot = getattr(order, "customer_snapshot", None) or {}
        data |= {
            "seller_comment": refund.seller_comment,
            "customer_email": snapshot.get("email"),
            "customer_name": " ".join(filter(None, [snapshot.get("first_name"), snapshot.get("last_name")])) or None,
            "order_status": getattr(order, "status", None),
            "decided_by": refund.decided_by,
        }
    return data


# ── E-mails (best-effort : un e-mail perdu ne bloque jamais la réclamation) ──

_CUSTOMER_TEMPLATES = {
    "received": ("refund.request_received", "refund_request_received"),
    "approved": ("refund.approved", "refund_approved"),
    "rejected": ("refund.rejected", "refund_rejected"),
    "completed": ("refund.completed", "refund_completed"),
}


def refund_email_variables(refund: RefundRequest) -> dict:
    amount = refund.amount_approved if refund.amount_approved is not None else refund.order_total
    return {
        "reason_label": REASON_LABELS.get(refund.reason, refund.reason),
        "refund_message": refund.message or "",
        "refund_amount": f"{Decimal(str(amount)):.2f}",
        "refund_note": refund.admin_note or "",
        "refund_reference": refund.refund_reference or "",
    }


async def notify_refund(db: AsyncSession, refund: RefundRequest, order: Order, event: str) -> None:
    """event : received | approved | rejected | completed (client) ;
    received déclenche aussi l'e-mail à la boutique."""
    from app.services.order_service import OrderService

    try:
        service = OrderService(db)
        event_type, template_key = _CUSTOMER_TEMPLATES[event]
        variables = refund_email_variables(refund)
        await service.notifications.send_order_email(
            order=order, event_type=event_type, template_key=template_key,
            variables=variables, event_suffix=refund.id,
        )
        if event == "received":
            _contact, owner = await service._get_tenant_owner_contact(order)
            if owner and owner.email:
                owner_name = " ".join(p for p in [owner.first_name, owner.last_name] if p) or None
                await service.notifications.send_tenant_email(
                    order=order, recipient=str(owner.email), owner_name=owner_name,
                    event_type="tenant.refund_request", template_key="tenant_refund_request",
                    event_suffix=refund.id, variables=variables,
                )
            await service.notifications.send_admin_alert(
                event_id=f"admin.refund_request-{order.id}-{refund.id}",
                event_type="admin.refund_request",
                recipients=settings.refund_alert_emails,
                variables={
                    "title": f"Nouvelle réclamation : commande #{order.order_code}",
                    "intro": "Un client signale un problème. La boutique a été prévenue ; la décision revient à l'admin.",
                    "rows": [
                        {"label": "Commande", "value": f"#{order.order_code}"},
                        {"label": "Boutique", "value": order.tenant_name_snapshot},
                        {"label": "Motif", "value": variables["reason_label"]},
                        {"label": "Montant", "value": f"{variables['refund_amount']} {order.currency}"},
                    ],
                    "action_label": "Voir les réclamations",
                    "admin_path": "/admin/finances/refunds",
                },
            )
    except Exception as exc:  # noqa: BLE001
        logger.warning("e-mail réclamation %s non envoyé order_id=%s: %s", event, order.id, exc)

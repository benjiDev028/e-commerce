"""Doubles débits : client encaissé par deux tentatives du même paiement.

Détectés par PaymentService._check_duplicate (callback ou contrôle du règlement)
et rangés dans payments.metadata_.duplicate_charges. L'argent en trop reste chez
la plateforme (jamais crédité à la boutique) : l'admin le rend au client depuis
l'espace MaishaPay (pas d'API de remboursement), puis le marque remboursé ici.
"""
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging import get_logger
from app.db.models.payment import Payment
from app.repositories.payment_repository import PaymentRepository

logger = get_logger("duplicate_charges")


def _row(payment: Payment) -> dict:
    meta = payment.metadata_ or {}
    return {
        "payment_id": payment.id,
        "order_id": payment.order_id,
        "order_code": payment.order_code,
        "tenant_id": payment.tenant_id,
        "payment_method": payment.payment_method,
        "phone_number": payment.phone_number,
        "customer_name": meta.get("customer_name"),
        "customer_email": meta.get("customer_email"),
        "amount": str(payment.amount),
        "currency": payment.currency,
        "paid_at": payment.paid_at,
        "paid_reference": meta.get("paid_reference") or payment.transaction_reference,
        "duplicates": meta.get("duplicate_charges") or [],
    }


class DuplicateChargeService:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def list(self, open_only: bool = True) -> list[dict]:
        rows = await self.db.execute(
            select(Payment)
            .where(Payment.metadata_.has_key("duplicate_charges"))
            .order_by(Payment.paid_at.desc())
            .limit(200)
        )
        result = [_row(p) for p in rows.scalars().all()]
        if open_only:
            result = [r for r in result if any(not d.get("refunded_at") for d in r["duplicates"])]
        return result

    async def mark_refunded(self, payment_id: str, ref: str, refund_reference: str, admin_id: str) -> dict:
        payment = (await self.db.execute(
            select(Payment).where(Payment.id == payment_id).with_for_update()
        )).scalar_one_or_none()
        if payment is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
        meta = dict(payment.metadata_ or {})
        duplicates = [dict(d) for d in meta.get("duplicate_charges") or []]
        target = next((d for d in duplicates if d.get("ref") == ref), None)
        if target is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Double débit introuvable")
        if target.get("refunded_at"):
            raise HTTPException(status.HTTP_409_CONFLICT, detail="Déjà marqué remboursé")
        target.update(
            refunded_at=datetime.now(timezone.utc).isoformat(),
            refund_reference=refund_reference,
            refunded_by=admin_id,
        )
        meta["duplicate_charges"] = duplicates
        payment.metadata_ = meta
        await PaymentRepository(self.db).add_event(
            payment.id, "payment.duplicate_refunded", {"ref": ref, "refund_reference": refund_reference},
        )
        await self.db.commit()
        logger.info("Double débit remboursé payment=%s ref=%s par admin=%s", payment.id, ref, admin_id)
        return _row(payment)

"""
Rattrapage finance : crée les PlatformTransaction manquantes pour les paiements PAID.

Avant le correctif de config (PLATFORM_COMMISSION_PCT absent), chaque événement
payment.completed échouait : aucun paiement n'a été enregistré en finance et les
soldes des boutiques sont restés à 0. Ce script rejoue handle_payment_completed
(idempotent) pour chaque paiement PAID sans transaction, au taux actuel.

Usage (dans le conteneur payment) :
    python -m app.scripts.backfill_finance          # dry-run : liste seulement
    python -m app.scripts.backfill_finance --apply  # enregistre
"""
import argparse
import asyncio
from collections import defaultdict
from decimal import Decimal

from sqlalchemy import select

from app.db.database import async_session
from app.db.models.payment import Payment
import app.db.models.payment_event  # noqa: F401 — relation de Payment, à enregistrer
from app.db.models.platform_transaction import PlatformTransaction
from app.services.finance_service import FinanceService


async def find_missing(db) -> list[Payment]:
    result = await db.execute(
        select(Payment)
        .outerjoin(PlatformTransaction, PlatformTransaction.payment_id == Payment.id)
        .where(Payment.status == "PAID", PlatformTransaction.id.is_(None))
        .order_by(Payment.paid_at.asc().nulls_last(), Payment.created_at.asc())
    )
    return list(result.scalars().all())


async def run(apply: bool) -> int:
    async with async_session() as db:
        missing = await find_missing(db)
        rates = await FinanceService(db).get_settings()

    print(f"{len(missing)} paiement(s) PAID sans transaction finance.")
    print(f"Taux appliqués : commission {rates.platform_commission_pct} %, MaishaPay {rates.maishapay_fee_pct} %")

    totals: dict[tuple[int, str], Decimal] = defaultdict(Decimal)
    for p in missing:
        totals[(p.tenant_id, p.currency.upper())] += Decimal(str(p.amount))
        print(f"  {p.id}  tenant={p.tenant_id}  {p.amount} {p.currency}  payé le {p.paid_at}")
    for (tenant_id, currency), gross in sorted(totals.items()):
        print(f"  → tenant {tenant_id} : {gross} {currency} brut")

    if not apply:
        print("Dry-run : rien n'a été écrit. Relancer avec --apply pour enregistrer.")
        return 0

    failed = 0
    for p in missing:
        # Une session par paiement : un échec n'annule pas les précédents.
        async with async_session() as db:
            try:
                await FinanceService(db).handle_payment_completed(
                    payment_id=str(p.id),
                    order_id=str(p.order_id),
                    tenant_id=p.tenant_id,
                    gross_amount=Decimal(str(p.amount)),
                    currency=p.currency,
                    fees=(p.metadata_ or {}).get("fees"),
                )
            except Exception as exc:  # noqa: BLE001 — on continue et on rapporte
                failed += 1
                await db.rollback()
                print(f"  ÉCHEC {p.id} : {exc}")

    print(f"Terminé : {len(missing) - failed} enregistré(s), {failed} échec(s).")
    return 1 if failed else 0


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--apply", action="store_true", help="enregistrer (sinon dry-run)")
    args = parser.parse_args()
    raise SystemExit(asyncio.run(run(args.apply)))


if __name__ == "__main__":
    main()

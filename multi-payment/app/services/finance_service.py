from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import get_logger
from app.db.models.platform_transaction import PlatformTransaction
from app.db.models.payout_request import PayoutRequest
from app.db.schemas.finance import (
    AdminFinanceOverview,
    DailyRevenue,
    PayoutRequestCreate,
    PayoutRequestListResponse,
    PayoutRequestRead,
    PlatformTransactionListResponse,
    PlatformSettingsRead,
    PlatformSettingsUpdate,
    PlatformTransactionRead,
    TenantBalanceListResponse,
    TenantBalanceRead,
)
from app.repositories.finance_repository import FinanceRepository

logger = get_logger("finance_service")

TWO = Decimal("0.01")


def _round(value: Decimal) -> Decimal:
    return value.quantize(TWO, rounding=ROUND_HALF_UP)


def client_fee_split(
    gross: Decimal, fees: Optional[dict], commission_pct: Decimal, cash: bool = False,
) -> Optional[dict]:
    """Répartition d'un paiement « frais client » (fees = détail figé à la commande,
    copié dans payment.metadata_["fees"]). None = ancien modèle.

    gross = prix vendeur + frais de service. MaishaPay retient m % de gross ;
    Zariha garde le reste des frais (absorbe les centimes d'arrondi) + la commission.
    """
    if not fees or fees.get("seller_subtotal") is None:
        return None
    gross = Decimal(str(gross))
    seller = Decimal(str(fees["seller_subtotal"]))
    maishapay_pct = Decimal("0") if cash else Decimal(str(fees.get("maishapay_pct") or 0))
    zariha_pct = Decimal(str(fees.get("zariha_pct") or 0))
    maishapay_fee = _round(gross * maishapay_pct / 100)
    zariha_fee = _round(gross - seller - maishapay_fee)
    commission = _round(seller * Decimal(str(commission_pct)) / 100)
    return {
        "seller_amount": seller,
        "maishapay_pct": maishapay_pct,
        "maishapay_fee": maishapay_fee,
        "zariha_pct": zariha_pct,
        "zariha_fee": zariha_fee,
        "commission": commission,
        "platform_net": _round(commission + zariha_fee),
        "tenant_net": _round(seller - commission),
    }


class FinanceService:
    def __init__(self, db: AsyncSession):
        self.repo = FinanceRepository(db)
        self.db = db

    # ── Internal: handle payment.completed event ──────────────────────────────

    async def handle_payment_completed(
        self,
        payment_id: str,
        order_id: str,
        tenant_id: int,
        gross_amount: Decimal,
        currency: str,
        collection: str = "online",
        fees: Optional[dict] = None,
    ) -> None:
        """
        Appelé depuis le consumer RabbitMQ quand payment.completed est reçu.
        Crée la PlatformTransaction et met à jour le TenantBalance.
        Idempotent (fix #4) : ignoré si la transaction existe déjà — le check
        en lecture ET l'index unique sur payment_id font double protection
        contre une re-livraison du message (race entre workers).
        """
        existing = await self.repo.get_transaction_by_payment_id(payment_id)
        if existing:
            logger.info("handle_payment_completed déjà traité payment_id=%s", payment_id)
            return

        rates = await self.get_settings()
        cash = collection == "cash"
        platform_fee_pct = rates.platform_commission_pct
        # Espèces : pas de frais de paiement, l'argent n'est pas passé par MaishaPay.
        maishapay_fee_pct = Decimal("0") if cash else rates.maishapay_fee_pct

        split = client_fee_split(gross_amount, fees, platform_fee_pct, cash)
        if split is not None:
            # Frais payés par le client (taux figés à la commande) : la boutique
            # reçoit son prix moins sa commission ; MaishaPay est payé par le client.
            maishapay_fee_pct = split["maishapay_pct"]
            platform_fee_amount = split["commission"]
            maishapay_fee_amount = split["maishapay_fee"]
            platform_net_amount = split["platform_net"]
            tenant_net_amount = split["tenant_net"]
        else:
            # Ancien modèle (paiement créé avant les frais client) : commission ET
            # frais de paiement à la charge de la boutique.
            platform_fee_amount = _round(gross_amount * platform_fee_pct / 100)
            maishapay_fee_amount = _round(gross_amount * maishapay_fee_pct / 100)
            platform_net_amount = platform_fee_amount
            tenant_net_amount = _round(gross_amount - platform_fee_amount - maishapay_fee_amount)

        tx = PlatformTransaction(
            payment_id=payment_id,
            order_id=order_id,
            tenant_id=tenant_id,
            gross_amount=gross_amount,
            currency=currency,
            platform_fee_pct=platform_fee_pct,
            platform_fee_amount=platform_fee_amount,
            maishapay_fee_pct=maishapay_fee_pct,
            maishapay_fee_amount=maishapay_fee_amount,
            platform_net_amount=platform_net_amount,
            tenant_net_amount=tenant_net_amount,
            seller_amount=split["seller_amount"] if split else None,
            zariha_fee_pct=split["zariha_pct"] if split else None,
            zariha_fee_amount=split["zariha_fee"] if split else None,
            collection=collection,
            # En ligne : bloqué jusqu'à livraison + délai. Espèces : la boutique a
            # déjà l'argent, seule la commission compte (dette).
            status="cash" if cash else "pending",
        )
        try:
            await self.repo.create_transaction(tx)
        except IntegrityError:
            # Deux workers ont traité le même message en parallèle : la tx
            # existe déjà (index unique). On la considère comme traitée.
            await self.db.rollback()
            logger.warning(
                "handle_payment_completed doublon (index unique) payment_id=%s", payment_id
            )
            return

        if cash:
            # Espèces : la boutique a encaissé tout le montant ; elle doit à Zariha
            # sa commission (+ les frais de service client dans le nouveau modèle).
            await self.repo.add_commission_due(tenant_id, platform_net_amount, currency.upper())
        else:
            await self.repo.add_pending(tenant_id, tenant_net_amount, currency.upper())
        await self.db.commit()

        logger.info(
            "finance: tx créée payment_id=%s tenant_id=%s gross=%s tenant_net=%s",
            payment_id, tenant_id, gross_amount, tenant_net_amount,
        )

    # ── Taux de commission ────────────────────────────────────────────────────

    async def get_settings(self) -> PlatformSettingsRead:
        """Taux en base ; repli sur la config si la ligne n'existe pas encore."""
        row = await self.repo.get_settings()
        if row is None:
            return PlatformSettingsRead(
                platform_commission_pct=Decimal(str(settings.PLATFORM_COMMISSION_PCT)),
                maishapay_fee_pct=Decimal(str(settings.MAISHAPAY_FEE_PCT)),
            )
        return PlatformSettingsRead(
            platform_commission_pct=Decimal(str(row.platform_commission_pct)),
            maishapay_fee_pct=Decimal(str(row.maishapay_fee_pct)),
            payout_hold_days=row.payout_hold_days,
            min_payout_amount=Decimal(str(row.min_payout_amount)),
            updated_by=row.updated_by,
            updated_at=row.updated_at,
        )

    async def update_settings(self, data: PlatformSettingsUpdate, admin_user_id: str) -> PlatformSettingsRead:
        row = await self.repo.save_settings(data.model_dump(), updated_by=admin_user_id)
        await self.db.commit()
        logger.info(
            "finance: réglages modifiés par admin=%s commission=%s%% frais=%s%% blocage=%sj min=%s",
            admin_user_id, row.platform_commission_pct, row.maishapay_fee_pct,
            row.payout_hold_days, row.min_payout_amount,
        )
        return await self.get_settings()

    # ── Admin endpoints ───────────────────────────────────────────────────────

    async def get_admin_overview(self) -> AdminFinanceOverview:
        data = await self.repo.get_admin_overview()
        return AdminFinanceOverview(**data)

    async def get_daily_revenue(self, days: int = 30) -> list[DailyRevenue]:
        rows = await self.repo.get_daily_revenue(days)
        return [DailyRevenue(**r) for r in rows]

    async def list_admin_transactions(
        self,
        tenant_id: Optional[int] = None,
        status: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> PlatformTransactionListResponse:
        rows, total = await self.repo.list_transactions(tenant_id, status, page, limit)
        return PlatformTransactionListResponse(
            data=[PlatformTransactionRead.model_validate(r) for r in rows],
            total=total,
            page=page,
            limit=limit,
        )

    async def list_admin_balances(self, page: int = 1, limit: int = 20) -> TenantBalanceListResponse:
        rows, total = await self.repo.list_balances(page, limit)
        return TenantBalanceListResponse(
            data=[TenantBalanceRead.model_validate(r) for r in rows],
            total=total,
        )

    async def list_admin_payouts(
        self,
        status: Optional[str] = None,
        page: int = 1,
        limit: int = 20,
    ) -> PayoutRequestListResponse:
        rows, total = await self.repo.list_payouts(status=status, page=page, limit=limit)
        return PayoutRequestListResponse(
            data=[PayoutRequestRead.model_validate(r) for r in rows],
            total=total,
            page=page,
            limit=limit,
        )

    async def review_payout(
        self,
        payout_id: str,
        new_status: str,
        admin_user_id: str,
        provider_reference: Optional[str] = None,
        admin_notes: Optional[str] = None,
    ) -> PayoutRequestRead:
        """
        Traite un payout admin.

        NOTE (fix LOW #3) : il n'existe pas encore d'intégration disbursement
        MaishaPay — le versement est exécuté HORS-LIGNE (manuellement) par
        l'équipe finance. « completed » n'est donc qu'un enregistrement comptable
        et la `provider_reference` fournie par l'admin sert de preuve du virement.
        La complétion la refuse sans cette référence.
        """
        if new_status not in ("completed", "rejected"):
            raise HTTPException(status_code=400, detail="Statut invalide")

        # Fix LOW #3 : marquer "completed" exige une preuve du transfert réel.
        if new_status == "completed" and not provider_reference:
            raise HTTPException(
                status_code=400,
                detail=(
                    "provider_reference requis pour compléter un payout : "
                    "référence du virement effectué hors-ligne"
                ),
            )

        # Premier fetch pour distinguer "introuvable" (404) de "déjà traité" (409)
        payout = await self.repo.get_payout(payout_id)
        if not payout:
            raise HTTPException(status_code=404, detail="Payout introuvable")

        # Mise à jour ATOMIQUE : ne réussit que si le payout est encore 'pending'.
        # Empêche deux admins de traiter la même demande en parallèle.
        payout = await self.repo.review_payout_atomic(
            payout_id,
            new_status=new_status,
            admin_user_id=admin_user_id,
            provider_reference=provider_reference,
            admin_notes=admin_notes,
        )
        if payout is None:
            raise HTTPException(status_code=409, detail="Cette demande a déjà été traitée")

        # Si rejeté, recréditer le solde DISPONIBLE du tenant (un seul recrédit
        # grâce à l'update atomique). N'incrémente PAS total_earned (fix #2) —
        # un rejet n'est pas un revenu supplémentaire.
        if new_status == "rejected":
            await self.repo.restore_available_balance(payout.tenant_id, Decimal(str(payout.amount)))

        await self.db.commit()
        await self.db.refresh(payout)
        return PayoutRequestRead.model_validate(payout)

    # ── Owner endpoints ───────────────────────────────────────────────────────

    async def get_owner_balance(self, tenant_id: int) -> TenantBalanceRead:
        balance = await self.repo.get_balance(tenant_id)
        if balance is None:
            # Retourner un solde vide si le tenant n'a pas encore de transactions
            from app.db.models.tenant_balance import TenantBalance
            from datetime import datetime, timezone
            dummy = TenantBalance(
                id=0,
                tenant_id=tenant_id,
                available_amount=Decimal("0"),
                total_earned=Decimal("0"),
                pending_amount=Decimal("0"),
                commission_due=Decimal("0"),
                currency="USD",
                updated_at=datetime.now(timezone.utc),
            )
            return TenantBalanceRead.model_validate(dummy)
        return TenantBalanceRead.model_validate(balance)

    async def list_owner_transactions(
        self,
        tenant_id: int,
        page: int = 1,
        limit: int = 20,
    ) -> PlatformTransactionListResponse:
        rows, total = await self.repo.list_transactions(tenant_id=tenant_id, page=page, limit=limit)
        return PlatformTransactionListResponse(
            data=[PlatformTransactionRead.model_validate(r) for r in rows],
            total=total,
            page=page,
            limit=limit,
        )

    async def list_owner_payouts(
        self,
        tenant_id: int,
        page: int = 1,
        limit: int = 20,
    ) -> PayoutRequestListResponse:
        rows, total = await self.repo.list_payouts(tenant_id=tenant_id, page=page, limit=limit)
        return PayoutRequestListResponse(
            data=[PayoutRequestRead.model_validate(r) for r in rows],
            total=total,
            page=page,
            limit=limit,
        )

    async def request_payout(
        self,
        tenant_id: int,
        data: PayoutRequestCreate,
    ) -> PayoutRequestRead:
        balance = await self.repo.get_balance(tenant_id)
        available = Decimal(str(balance.available_amount)) if balance else Decimal("0")
        balance_currency = balance.currency.upper() if balance else data.currency.upper()

        # Garde devise (fix MEDIUM) : le montant demandé n'est comparable au solde
        # que dans la MÊME devise. Il n'existe qu'un solde (une devise) par tenant
        # et aucune conversion de change — refuser tout payout dans une devise
        # différente de celle du solde plutôt que de comparer des nombres nus.
        if data.currency.upper() != balance_currency:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Le payout doit être demandé dans la devise du solde "
                    f"({balance_currency}), reçu {data.currency.upper()}."
                ),
            )

        minimum = (await self.get_settings()).min_payout_amount
        if data.amount < minimum:
            raise HTTPException(
                status_code=400,
                detail=f"Montant minimum de retrait : {minimum} {balance_currency}",
            )

        if data.amount > available:
            raise HTTPException(
                status_code=400,
                detail=f"Solde insuffisant. Disponible : {available} {balance_currency}",
            )

        # Vérifier qu'il n'y a pas déjà une demande en cours
        pending, _ = await self.repo.list_payouts(tenant_id=tenant_id, status="pending", limit=1)
        if pending:
            raise HTTPException(status_code=409, detail="Une demande de payout est déjà en attente")

        # Déduire immédiatement du solde (opération atomique, garde-fou anti-overdraft).
        # La déduction atomique protège contre deux demandes de payout concurrentes :
        # seule la première qui dispose du solde aboutit, l'autre échoue ici.
        try:
            await self.repo.deduct_balance(tenant_id, data.amount)
        except ValueError as exc:
            await self.db.rollback()
            raise HTTPException(
                status_code=400,
                detail=f"Solde insuffisant. {exc}",
            ) from exc

        payout = PayoutRequest(
            tenant_id=tenant_id,
            amount=data.amount,
            currency=data.currency,
            phone_number=data.phone_number,
            status="pending",
        )
        try:
            payout = await self.repo.create_payout(payout)
        except IntegrityError as exc:
            # Index unique partiel (005) : un payout pending existe déjà pour ce
            # tenant (créé entre notre check et notre insert → course TOCTOU
            # résolue par la DB). Rollback : annule aussi la déduction faite plus
            # haut, la course est perdue proprement.
            await self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Une demande de payout est déjà en attente",
            ) from exc
        await self.db.commit()
        await self.db.refresh(payout)
        await self._alert_admins_payout(payout)
        return PayoutRequestRead.model_validate(payout)

    async def _alert_admins_payout(self, payout: PayoutRequest) -> None:
        """Prévient l'équipe admin qu'un vendeur attend son versement (best-effort)."""
        if not settings.ADMIN_ALERT_EMAILS:
            return
        from app.core.events import publish_notification_request

        try:
            await publish_notification_request({
                "event_id": f"admin-payout-request-{payout.id}",
                "event_type": "admin.payout_request",
                "template_key": "admin_alert",
                "locale": "fr",
                "channels": ["email"],
                "recipients": {"email": list(dict.fromkeys(settings.ADMIN_ALERT_EMAILS))},
                "variables": {
                    "title": f"Demande de versement : {payout.amount} {payout.currency}",
                    "intro": "Un vendeur demande le versement de son solde. Envoyez le montant puis validez la demande.",
                    "rows": [
                        {"label": "Boutique", "value": f"n° {payout.tenant_id}"},
                        {"label": "Montant", "value": f"{payout.amount} {payout.currency}"},
                        {"label": "Numéro Mobile Money", "value": payout.phone_number or "—"},
                    ],
                    "action_label": "Ouvrir Finances",
                    "admin_path": "/admin/finances",
                },
            })
        except Exception as exc:  # noqa: BLE001 — la demande reste visible dans Finances
            logger.warning("Alerte admin versement non envoyée payout_id=%s: %s", payout.id, exc)

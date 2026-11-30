import secrets
from decimal import ROUND_HALF_UP, Decimal
from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.identity import check_operator
from app.services.payment_rules import CARD_CURRENCIES, MOBILE_MONEY_CURRENCIES, check_payment_rules
from app.core.events import publish_event, publish_notification_request
from app.core.order_client import fetch_order_payment_snapshot
from app.core.logging import get_logger
from app.db.models.payment import Payment
from app.db.schemas.payment import (
    DeliveryPaymentChoice,
    PaymentInitiateRequest,
    PaymentRetryRequest,
    PaymentListItem,
    PaymentListResponse,
)
from app.repositories.payment_repository import PaymentRepository
from app.services.maishapay_client import MaishaPayHTTPError
from app.services.providers import (
    FAILED,
    PAID,
    PENDING,
    CardCollector,
    MobileMoneyCollector,
    ProviderResult,
)

logger = get_logger("payment_service")

# Message montré au client quand MaishaPay refuse ou ne répond pas — le détail
# technique (réponse brute, URL, clés) reste dans les logs.
PROVIDER_ERROR_MESSAGE = (
    "Le paiement n'a pas pu être lancé. Vérifiez le numéro et l'opérateur, "
    "puis réessayez dans quelques instants."
)

# Normalisation des méthodes de paiement frontend → valeurs DB
_METHOD_MAP = {
    "mobile_money": "MOBILE_MONEY",
    "MOBILE_MONEY": "MOBILE_MONEY",
    "card":         "CARD",
    "CARD":         "CARD",
}


def _make_transaction_reference(payment_id: str, attempt: int = 1) -> str:
    """Référence unique envoyée à MaishaPay.
    MaishaPay exige une référence différente à chaque tentative → suffixe -{n}."""
    return f"pay-{payment_id}" if attempt <= 1 else f"pay-{payment_id}-{attempt}"


def _remember_reference(payment: Payment, meta: dict) -> None:
    """Avant une nouvelle tentative, garde la référence en cours dans l'historique :
    si le client valide finalement l'ancienne (PIN tapé en retard, ancienne page
    carte toujours valide), son callback et la réconciliation la retrouvent."""
    if not payment.transaction_reference:
        return
    previous = list(meta.get("previous_references") or [])
    previous.append({
        "ref": payment.transaction_reference,
        "provider_ref": payment.provider_reference,
        # Pour savoir si cette demande peut encore être payée (voir _open_attempt)
        "method": payment.payment_method,
        "phone": payment.phone_number,
        "at": _attempt_started(payment, meta).isoformat(),
        # Réponse MaishaPay perdue au lancement : demande peut-être jamais créée
        **({"unconfirmed": True} if meta.get("attempt_unconfirmed") else {}),
    })
    meta["previous_references"] = previous[-10:]


def _parse_dt(value) -> datetime | None:
    if isinstance(value, datetime):
        return value
    try:
        return datetime.fromisoformat(value) if value else None
    except (TypeError, ValueError):
        return None


def _attempt_started(payment: Payment, meta: dict) -> datetime:
    """Début de la tentative en cours."""
    # Pas updated_at : il bouge à chaque écriture et garderait la tentative « fraîche ».
    return _parse_dt(meta.get("last_attempt_at")) or payment.created_at


def _open_window(method: str | None, unconfirmed: bool = False) -> timedelta:
    """Durée au-delà de laquelle une demande restée « en attente » chez MaishaPay
    est tenue pour expirée (secours si MaishaPay ne la passe jamais en échec)."""
    if unconfirmed:
        # Réponse perdue au lancement : peut-être jamais créée, attente plus courte
        return timedelta(minutes=settings.PAYMENT_UNCONFIRMED_ATTEMPT_MINUTES)
    if method == "CARD":
        return timedelta(minutes=settings.PAYMENT_CARD_PAGE_MAX_OPEN_MINUTES)
    return timedelta(minutes=settings.PAYMENT_ATTEMPT_MAX_OPEN_MINUTES)


def _attempt_conflict(open_attempt: dict) -> HTTPException:
    """Refus d'une nouvelle demande tant qu'une autre peut encore être payée."""
    minutes = max(1, int((open_attempt["until"] - datetime.now(timezone.utc)).total_seconds() // 60) + 1)
    if open_attempt["method"] == "CARD":
        where = "Une page de paiement par carte est encore ouverte pour cette commande."
        what = "Terminez le paiement sur cette page"
    else:
        phone = open_attempt.get("phone") or ""
        end = f" (numéro se terminant par {phone[-3:]})" if len(phone) >= 3 else ""
        where = f"Une demande Mobile Money est encore active{end}."
        what = "Validez-la ou refusez-la sur le téléphone"
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail=(
            f"{where} {what}, pour ne pas être débité deux fois. "
            f"Sans réponse, une nouvelle demande sera possible dans {minutes} min au plus tard."
        ),
    )


def _split_full_name(full_name: str | None) -> tuple[str, str]:
    """« Jean Dupont » → ("Jean", "Dupont") ; vide → ("Client", "")."""
    parts = (full_name or "").strip().split(maxsplit=1)
    first = parts[0] if parts else "Client"
    last  = parts[1] if len(parts) > 1 else ""
    return first, last


def _customer_fields_from_request(data: PaymentInitiateRequest) -> dict:
    """Champs client requis par les payloads v2/v3 (order + paymentChannel)."""
    first, last = _split_full_name(data.customer_name)
    return {
        "customer_firstname":    first,
        "customer_lastname":     last,
        "customer_address":      data.customer_address or "",
        "customer_city":         data.customer_city or "",
        "customer_phone_number": data.phone_number or "",
        "customer_email":        data.customer_email or "",
    }


def _customer_fields_from_payment(payment: Payment) -> dict:
    """Variante « paiement à la livraison » : reconstruit depuis metadata_."""
    meta = payment.metadata_ or {}
    first, last = _split_full_name(meta.get("customer_name"))
    return {
        "customer_firstname":    first,
        "customer_lastname":     last,
        "customer_address":      meta.get("customer_address") or "",
        "customer_city":         meta.get("customer_city") or "",
        "customer_phone_number": payment.phone_number or "",
        "customer_email":        meta.get("customer_email") or "",
    }


def money(value) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def authorize_payment_initiation(snapshot: dict, actor: dict | None) -> None:
    """Refuse d'initier le paiement d'une commande qui n'est pas payable par l'acteur.

    - commande hors PENDING / déjà payée → 409
    - commande d'un utilisateur → seul ce même utilisateur (ou un admin) peut payer
      (une commande guest, sans user_id, reste payable via son order_id UUID).
    """
    if snapshot.get("status") != "PENDING" or snapshot.get("payment_status") not in ("UNPAID", None):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cette commande n'est plus payable",
        )
    owner_id = snapshot.get("user_id")
    if not owner_id:
        return
    if actor and actor.get("role") == "admin":
        return
    if not actor or str(actor.get("user_id", "")) != str(owner_id):
        logger.warning("SECURITY payment_initiation_not_owner order_id=%s", snapshot.get("order_id"))
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accès refusé",
        )


def order_fees(snapshot: dict) -> dict | None:
    """Détail des frais client de la commande (snapshot order) — None si la commande
    est antérieure aux frais client (pas de seller_subtotal)."""
    if snapshot.get("seller_subtotal") is None:
        return None
    return {
        "seller_subtotal": str(snapshot["seller_subtotal"]),
        "service_fee": str(snapshot.get("service_fee_amount") or "0"),
        "maishapay_pct": str(snapshot.get("maishapay_fee_pct") or "0"),
        "zariha_pct": str(snapshot.get("zariha_fee_pct") or "0"),
        "fee_schedule_id": snapshot.get("fee_schedule_id"),
    }


class PaymentService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = PaymentRepository(db)
        self.mobile_money = MobileMoneyCollector()
        self.card = CardCollector()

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

        # CRITICAL (montant falsifié) : montant, devise, boutique et propriétaire
        # viennent de la commande (service order), jamais de la requête — sinon
        # un client paie 0,01 pour une commande de 500 et MaishaPay confirme
        # bien « PAID ».
        snapshot = await fetch_order_payment_snapshot(str(data.order_id))
        authorize_payment_initiation(snapshot, actor)
        if data.amount is not None and money(data.amount) != money(snapshot["total"]):
            logger.warning(
                "SECURITY payment_amount_ignored order_id=%s client=%s order=%s",
                data.order_id, data.amount, snapshot["total"],
            )
        data = data.model_copy(update={
            "amount": snapshot["total"],
            "currency": snapshot["currency"],
            "tenant_id": snapshot["tenant_id"],
            "user_id": snapshot["user_id"],
            "order_code": snapshot.get("order_code") or data.order_code,
        })

        payment_timing = (
            data.payment_timing
            if data.payment_timing in ("PAY_NOW", "PAY_ON_DELIVERY")
            else "PAY_ON_DELIVERY"
        )
        if data.payment_method:
            payment_method = _METHOD_MAP.get(data.payment_method, "MOBILE_MONEY")
        elif payment_timing == "PAY_ON_DELIVERY":
            # Le client choisira Mobile Money ou carte sur le lien, au moment de payer
            payment_method = "UNDECIDED"
        else:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Choisissez un mode de paiement : Mobile Money ou carte.",
            )
        # Règles MaishaPay (devise, minimum, téléphone, opérateur) AVANT de créer le
        # paiement. Mode encore inconnu : seule la devise est vérifiée ici.
        if payment_method == "UNDECIDED":
            if (data.currency or "").upper() not in MOBILE_MONEY_CURRENCIES | CARD_CURRENCIES:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Le paiement en ligne n'accepte pas la devise {data.currency}.",
                )
        else:
            check_payment_rules(
                method=payment_method, currency=data.currency, amount=data.amount,
                phone=data.phone_number, operator=data.operator,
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
            # Les callbacks MaishaPay ne transmettent pas l'email du client — on le
            # mémorise ici pour les notifications de confirmation / échec et pour
            # reconstruire plus tard le payload v2/v3 (paiement à la livraison).
            metadata_={
                "customer_email": data.customer_email,
                "customer_name": data.customer_name,
                "customer_address": data.customer_address,
                "customer_city": data.customer_city,
                "card_type": data.card_type,
                # Frais client figés à la commande (lus chez order, jamais du client) :
                # servent à la répartition financière au paiement. Absent = ancien modèle.
                "fees": order_fees(snapshot),
            },
        )

        try:
            created = await self.repository.create(payment)
            await self.repository.add_event(created.id, "payment.created")
            await self.db.commit()
        except IntegrityError as exc:
            # Double clic : la requête jumelle a créé le paiement (order_id unique).
            await self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Un paiement existe déjà pour cette commande",
            ) from exc
        except SQLAlchemyError as exc:
            await self.db.rollback()
            logger.error("Erreur DB création paiement order_id=%s: %s", data.order_id, exc)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="La création du paiement a échoué",
            ) from exc

        if payment_timing == "PAY_NOW":
            await self._initiate_now(created, data)
        else:
            await self._prepare_delivery(created, data)

        return created

    # ─── Lecture ──────────────────────────────────────────────────────────────

    async def get_payment(self, payment_id: UUID, actor: dict) -> Payment:
        payment = await self.repository.get_by_id(str(payment_id))
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
        self._check_access(payment, actor)
        return payment

    async def get_return_status(self, payment_id: UUID) -> Payment:
        """Retour de MaishaPay : sans authentification (l'id est un UUID v4 non
        devinable, la réponse est minimale). Interroge MaishaPay si le paiement
        est encore PENDING, le callback pouvant arriver après le client."""
        payment = await self.repository.get_by_id(str(payment_id))
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
        await self._maybe_reconcile(payment)
        return payment

    async def get_payment_by_order(self, order_id: UUID, actor: dict) -> Payment:
        payment = await self.repository.get_by_order_id(str(order_id))
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
        self._check_access(payment, actor)
        # Poll checkout (5s) : si PENDING, on vérifie le statut réel chez MaishaPay
        # (réconciliation) pour ne pas rester bloqué en PENDING sans callback.
        await self._maybe_reconcile(payment)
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

    # ─── PAY_NOW — v2 mobile money / v3 carte (asynchrones, confirmées par callback) ──

    async def _initiate_now(
        self, payment: Payment, data: PaymentInitiateRequest
    ) -> None:
        """Initie le paiement immédiat. Plus d'appel synchrone 120s (v1) :
        v2/v3 renvoient PENDING et la confirmation arrive par callback."""
        customer = _customer_fields_from_request(data)
        reference = _make_transaction_reference(payment.id)
        description = f"Commande {payment.order_code or payment.order_id[-8:]}"
        if payment.payment_method == "MOBILE_MONEY" and data.phone_number:
            call = lambda: self.mobile_money.initiate(  # noqa: E731
                amount=data.amount,
                currency=data.currency.upper(),
                phone=data.phone_number,
                operator=data.operator,
                transaction_reference=reference,
                description=description,
                customer_name=f"{customer['customer_firstname']} {customer['customer_lastname']}".strip(),
                customer_email=customer["customer_email"],
            )
        elif payment.payment_method == "CARD":
            # v3 : la saisie de la carte se fait SUR la paymentPage (CyberSource).
            # On n'envoie jamais du PAN/CVV — seulement l'identité du client.
            call = lambda: self.card.initiate(  # noqa: E731
                amount=data.amount,
                currency=data.currency.upper(),
                transaction_reference=reference,
                description=description,
                card_type=data.card_type or "visa",
                **customer,
            )
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Téléphone requis pour le paiement Mobile Money immédiat",
            )
        result = await self._launch(payment, dict(payment.metadata_ or {}), reference, 2, call)

        # Le paiement reste PENDING tant que le callback n'a pas confirmé (v2/v3).
        # On publie payment.pending (info) — l'auto-confirmation de la commande se
        # fera sur payment.completed (callback).
        if result.status == PAID:
            await self._confirm_payment(payment, result.provider_reference)
        else:
            await publish_event(f"payment.{result.status.lower()}", {
                "order_id": payment.order_id,
                "payment_id": payment.id,
                "amount": str(payment.amount),
                "currency": payment.currency,
            })

    # ─── Nouvelle tentative (PAY_NOW refusé, abandonné ou jamais initié) ──────

    async def retry_payment(
        self, payment_id: UUID, data: PaymentRetryRequest, actor: dict | None
    ) -> dict:
        """Relance un paiement PAY_NOW non abouti sur le même Payment, avec une
        nouvelle référence MaishaPay (exigée à chaque tentative).

        Anti double-débit : une tentative PENDING récente n'est pas relancée ;
        on vérifie d'abord son statut réel chez MaishaPay."""
        payment = await self.repository.get_by_id(str(payment_id))
        if not payment:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paiement introuvable")
        if payment.user_id:
            self._check_access(payment, actor or {})
        if payment.payment_timing != "PAY_NOW":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Paiement à la livraison : utilisez le lien reçu par email",
            )
        # Verrou jusqu'au commit : un double clic attend la fin du premier.
        payment = await self.repository.lock(payment)
        if payment.status == PAID:
            return {"status": PAID, "payment_page_url": None}

        open_attempt = await self._open_attempt(payment)
        if open_attempt and open_attempt["status"] == PAID:
            return {"status": PAID, "payment_page_url": None}
        if open_attempt:
            if open_attempt["current"] and open_attempt["method"] == "CARD" and payment.payment_page_url:
                # Deux onglets / retour arrière : la même page, payable une seule fois.
                return {"status": PENDING, "payment_page_url": payment.payment_page_url}
            raise _attempt_conflict(open_attempt)
        meta = dict(payment.metadata_ or {})

        # La commande doit être encore payable (ni annulée, ni expirée).
        snapshot = await fetch_order_payment_snapshot(payment.order_id)
        if snapshot.get("status") != "PENDING":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cette commande n'est plus payable (annulée ou expirée)",
            )

        if payment.payment_method == "MOBILE_MONEY":
            phone = data.phone_number or payment.phone_number
            operator = data.operator or payment.operator
            if not phone:
                raise HTTPException(status_code=400, detail="Numéro Mobile Money requis")
            try:
                # Un seul des deux changé : l'autre vient de la tentative précédente
                check_operator(phone, operator)
            except ValueError as exc:
                raise HTTPException(status_code=422, detail=str(exc))
            payment.phone_number, payment.operator = phone, operator

        attempt = int(meta.get("txn_attempt", 2))
        reference = _make_transaction_reference(payment.id, attempt)
        customer = _customer_fields_from_payment(payment)
        description = f"Commande {payment.order_code or payment.order_id[-8:]}"
        if payment.payment_method == "MOBILE_MONEY":
            call = lambda: self.mobile_money.initiate(  # noqa: E731
                amount=payment.amount,
                currency=payment.currency,
                phone=payment.phone_number,
                operator=payment.operator,
                transaction_reference=reference,
                description=description,
                customer_name=f"{customer['customer_firstname']} {customer['customer_lastname']}".strip(),
                customer_email=customer["customer_email"],
            )
        else:
            call = lambda: self.card.initiate(  # noqa: E731
                amount=payment.amount,
                currency=payment.currency,
                transaction_reference=reference,
                description=description,
                card_type=data.card_type or meta.get("card_type") or "visa",
                **customer,
            )
        result = await self._launch(payment, meta, reference, attempt + 1, call)
        if result.status == PAID:
            await self._confirm_payment(payment, result.provider_reference)
        return {"status": payment.status, "payment_page_url": payment.payment_page_url}

    # ─── PAY_ON_DELIVERY — lien interne /paiement/{token} ─────────────────────

    async def _prepare_delivery(
        self, payment: Payment, data: PaymentInitiateRequest
    ) -> None:
        """Prépare le lien de paiement à la livraison :
        - Mobile money : token + email interne (v2 déclenché au clic).
        - Carte : appel v3 à la commande → payment_page_url stockée, email interne
          qui redirige vers le paymentPage.
        """
        token = secrets.token_urlsafe(32)

        payment.payment_link_token = token
        # Pas d'échéance avant la livraison : le client peut payer avant ou après
        # avoir reçu sa commande. Le règlement fixe l'échéance à la livraison
        # (+ PAYMENT_LINK_EXPIRY_DAYS) et ferme le lien si la commande est annulée.
        payment.payment_link_expires_at = None
        payment.transaction_reference = _make_transaction_reference(payment.id)

        if payment.payment_method == "CARD":
            customer = _customer_fields_from_request(data)
            try:
                # v3 à la commande : génère la paymentPage réutilisable. La saisie
                # carte a lieu sur CyberSource — aucune donnée carte ici.
                result = await self.card.initiate(
                    amount=data.amount,
                    currency=data.currency.upper(),
                    transaction_reference=payment.transaction_reference,
                    description=f"Commande {payment.order_code or payment.order_id[-8:]}",
                    card_type=data.card_type or "visa",
                    **customer,
                )
                payment.provider_reference = result.provider_reference
                payment.payment_page_url = result.payment_page_url
                payment.raw_response = result.raw_response
                payment.metadata_ = {
                    **(payment.metadata_ or {}),
                    "last_attempt_at": datetime.now(timezone.utc).isoformat(),
                }
            except Exception as exc:
                # La commande reste créée ; le lien interne affichera une erreur.
                logger.error(
                    "v3 (carte livraison) échoué order_id=%s: %s", payment.order_id, exc,
                )
                payment.metadata_ = {**(payment.metadata_ or {}), "payment_page_failed": True}

        try:
            await self.repository.save(payment)
            await self.repository.add_event(payment.id, "payment.link_created")
            await self.db.commit()
        except SQLAlchemyError as exc:
            await self.db.rollback()
            logger.error("Erreur save lien order_id=%s: %s", payment.order_id, exc)
            return

        pay_url = f"{settings.FRONTEND_URL}/paiement/{token}"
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

        if data.customer_email:
            await publish_notification_request({
                "event_type": "payment.link_created",
                "template_key": "payment_link",
                "locale": "fr",
                "channels": ["email"],
                "recipients": {"email": [data.customer_email]},
                "variables": common_variables,
            })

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
        else:
            logger.warning(
                "Owner email introuvable pour tenant_id=%s — notification owner ignorée",
                data.tenant_id,
            )

        logger.info(
            "Lien de livraison prêt order_id=%s method=%s",
            payment.order_id, payment.payment_method,
        )

    # ─── Page de paiement publique (/paiement/{token}) ────────────────────────

    async def _load_link_payment(self, token: str) -> Payment:
        payment = await self.repository.get_by_payment_link_token(token)
        if not payment:
            raise HTTPException(status_code=404, detail="Lien de paiement invalide")
        if payment.payment_link_expires_at and datetime.now(timezone.utc) > payment.payment_link_expires_at:
            raise HTTPException(status_code=410, detail="Lien de paiement expiré")
        # Un essai en ligne raté (FAILED) ne clôt pas le lien : le client peut
        # réessayer ou changer de moyen tant que le lien est valide.
        if payment.status == "EXPIRED":
            # Commande annulée (ou ancien lien expiré) : on n'encaisse plus.
            raise HTTPException(status_code=410, detail="Ce lien n'est plus valable : la commande a été annulée ou le délai est dépassé.")
        return payment

    async def get_payment_link_data(self, token: str) -> dict:
        """Données publiques pour la page /paiement/:token (frontend)."""
        payment = await self._load_link_payment(token)
        if not payment.payment_link_accessed_at:
            payment.payment_link_accessed_at = datetime.now(timezone.utc)
            await self.db.commit()

        # Page /paiement (poll) : si PENDING, réconciliation par lookup pour
        # confirmer un paiement dont le callback n'est pas arrivé.
        await self._maybe_reconcile(payment)

        meta = payment.metadata_ or {}
        open_until = None
        if payment.status == PENDING:
            open_until = _attempt_started(payment, meta) + _open_window(
                payment.payment_method, bool(meta.get("attempt_unconfirmed")),
            )
        return {
            "order_ref": payment.order_code or str(payment.order_id)[-8:].upper(),
            "order_id": payment.order_id,
            "amount": str(payment.amount),
            "currency": payment.currency,
            "payment_method": payment.payment_method,      # MOBILE_MONEY | CARD | UNDECIDED
            # Modes proposables sur la page selon la devise de la commande
            "mobile_money_allowed": payment.currency in MOBILE_MONEY_CURRENCIES,
            "card_allowed": payment.currency in CARD_CURRENCIES,
            # Numéro donné à la commande : proposé d'office pour le Mobile Money
            "phone_number": payment.phone_number if (payment.phone_number or "").startswith("+243") else None,
            "operator": payment.operator,
            "status": payment.status,                       # UNPAID | PENDING | PAID...
            "expires_at": payment.payment_link_expires_at,
            # Une autre demande (autre numéro, autre moyen) est possible au plus tard à cette heure.
            "open_until": open_until,
            # Carte : lien MaishaPay réutilisable à ouvrir dans le navigateur.
            "payment_page_url": payment.payment_page_url,
            # Carte : échec de génération du paymentPage (à signaler à l'utilisateur).
            "payment_page_failed": bool(meta.get("payment_page_failed")),
        }

    async def initiate_delivery_payment(self, token: str, choice: DeliveryPaymentChoice | None = None) -> dict:
        """Paiement depuis le lien « à la livraison », au clic sur « Payer ».

        Le client choisit ici Mobile Money (opérateur + numéro) ou carte (réseau) ;
        sans choix, le mode enregistré à la commande est repris (anciens liens).
        - Mobile Money : push v2 ; idempotent tant que le push est en attente.
        - Carte : page MaishaPay v3 créée maintenant, renvoyée pour redirection.
        Chaque nouvelle tentative a sa propre transaction_reference (metadata_).
        """
        payment = await self._load_link_payment(token)
        # Verrou jusqu'au commit : un double clic attend la fin du premier.
        payment = await self.repository.lock(payment)
        if payment.status == PAID:
            return {"status": PAID}

        method = _METHOD_MAP.get(choice.payment_method) if choice else payment.payment_method
        if method not in ("MOBILE_MONEY", "CARD"):
            raise HTTPException(
                status_code=422,
                detail="Choisissez Mobile Money ou carte pour payer.",
            )
        phone = (choice.phone_number if choice else None) or payment.phone_number
        operator = (choice.operator if choice else None) or payment.operator

        # Une seule demande payable à la fois, tous moyens confondus.
        open_attempt = await self._open_attempt(payment)
        if open_attempt and open_attempt["status"] == PAID:
            return {"status": PAID}
        if open_attempt:
            same = open_attempt["current"] and method == open_attempt["method"]
            if same and method == "MOBILE_MONEY" and phone == payment.phone_number \
                    and operator == payment.operator:
                # Même numéro : on ré-affiche « validez sur votre téléphone ».
                return {"status": PENDING, "payment_method": method}
            if same and method == "CARD" and payment.payment_page_url:
                # La même page de paiement, payable une seule fois.
                return {"status": PENDING, "payment_method": method,
                        "payment_page_url": payment.payment_page_url}
            raise _attempt_conflict(open_attempt)
        check_payment_rules(
            method=method, currency=payment.currency, amount=payment.amount,
            phone=phone, operator=operator if method == "MOBILE_MONEY" else None,
        )
        if method == "MOBILE_MONEY":
            if not (phone or "").startswith("+243"):
                raise HTTPException(status_code=422, detail="Numéro Mobile Money RDC requis.")
            try:
                check_operator(phone, operator)
            except ValueError as exc:
                raise HTTPException(status_code=422, detail=str(exc)) from exc

        meta = dict(payment.metadata_ or {})
        if choice and choice.card_type:
            meta["card_type"] = choice.card_type
        payment.payment_method = method
        payment.phone_number = phone
        payment.operator = operator if method == "MOBILE_MONEY" else payment.operator

        if method == "CARD":
            return await self._initiate_delivery_card(payment, meta)

        attempt = int(meta.get("txn_attempt", 1))
        reference = _make_transaction_reference(payment.id, attempt)
        customer = _customer_fields_from_payment(payment)
        call = lambda: self.mobile_money.initiate(  # noqa: E731
            amount=payment.amount,
            currency=payment.currency,
            phone=payment.phone_number or "",
            operator=payment.operator,
            transaction_reference=reference,
            description=f"Commande {payment.order_code or payment.order_id[-8:]}",
            customer_name=f"{customer['customer_firstname']} {customer['customer_lastname']}".strip(),
            customer_email=customer["customer_email"],
        )
        result = await self._launch(payment, meta, reference, attempt + 1, call)
        if result.status == PAID:
            await self._confirm_payment(payment, result.provider_reference)
            return {"status": PAID}
        return {"status": PENDING, "payment_method": "MOBILE_MONEY"}

    async def _initiate_delivery_card(self, payment: Payment, meta: dict) -> dict:
        """Lien à la livraison, carte : page MaishaPay v3 créée au moment de payer."""
        attempt = int(meta.get("txn_attempt", 1))
        reference = _make_transaction_reference(payment.id, attempt)
        meta.pop("payment_page_failed", None)
        call = lambda: self.card.initiate(  # noqa: E731
            amount=payment.amount,
            currency=payment.currency,
            transaction_reference=reference,
            description=f"Commande {payment.order_code or payment.order_id[-8:]}",
            card_type=meta.get("card_type") or "visa",
            **_customer_fields_from_payment(payment),
        )
        result = await self._launch(
            payment, meta, reference, attempt + 1, call,
            error_message="Le paiement par carte est momentanément indisponible. Réessayez ou payez par Mobile Money.",
        )
        return {"status": payment.status, "payment_method": "CARD", "payment_page_url": result.payment_page_url}

    async def _launch(
        self, payment: Payment, meta: dict, reference: str, next_attempt: int, call,
        error_message: str = PROVIDER_ERROR_MESSAGE,
    ) -> ProviderResult:
        """Lance une demande MaishaPay en enregistrant SA RÉFÉRENCE AVANT l'appel.

        Sans ça, une réponse perdue (délai dépassé, 5xx) alors que MaishaPay a bien
        envoyé la demande laissait une référence inconnue : le client validait son
        PIN, le callback était « introuvable » et la commande s'annulait, payée.
        - refus net (MaishaPayHTTPError : refus, paramètres, MaishaPay injoignable)
          → la demande n'existe pas : état d'avant remis, référence grillée ;
        - réponse perdue, Mobile Money → la demande a peut-être été envoyée : reste
          PENDING sous cette référence (callback et vérification la retrouvent) ;
        - réponse perdue, carte → la page n'a jamais été montrée, donc impayable :
          état d'avant remis.
        `meta` : copie des metadata à enregistrer (préparée par l'appelant)."""
        before = (
            payment.status, payment.transaction_reference, payment.provider_reference,
            payment.payment_page_url, dict(payment.metadata_ or {}),
        )
        if payment.transaction_reference and reference != payment.transaction_reference:
            _remember_reference(payment, meta)
        meta["txn_attempt"] = next_attempt
        meta["last_attempt_at"] = datetime.now(timezone.utc).isoformat()
        meta["attempt_unconfirmed"] = True
        meta.pop("last_reconcile_at", None)
        payment.transaction_reference = reference
        payment.provider_reference = None
        payment.payment_page_url = None
        payment.metadata_ = meta
        payment.status = PENDING
        await self.repository.save(payment)
        await self.repository.add_event(payment.id, "payment.attempt_started", {"ref": reference})
        await self.db.commit()   # référence durable avant l'appel (libère aussi le verrou)

        try:
            result = await call()
        except Exception as exc:  # noqa: BLE001
            lost = not isinstance(exc, MaishaPayHTTPError)
            if lost and payment.payment_method != "CARD":
                logger.error(
                    "Réponse MaishaPay perdue order_id=%s ref=%s: %r — demande gardée en attente",
                    payment.order_id, reference, exc,
                )
                return ProviderResult(status=PENDING)
            logger.error("Demande MaishaPay non créée order_id=%s ref=%s: %s", payment.order_id, reference, exc)
            payment = await self.repository.lock(payment)
            if payment.transaction_reference == reference and payment.status == PENDING:
                old_status, old_ref, old_provider_ref, old_page, old_meta = before
                old_meta["txn_attempt"] = next_attempt   # référence grillée : jamais réutilisée
                payment.status, payment.transaction_reference = old_status, old_ref
                payment.provider_reference, payment.payment_page_url = old_provider_ref, old_page
                payment.metadata_ = old_meta
                await self.repository.save(payment)
                await self.repository.add_event(
                    payment.id, "payment.attempt_rejected", {"ref": reference, "reason": str(exc)[:200]},
                )
            await self.db.commit()
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=error_message) from exc

        # Un callback a pu passer pendant l'appel : on relit sous verrou.
        payment = await self.repository.lock(payment)
        if payment.transaction_reference == reference:
            meta = dict(payment.metadata_ or {})
            meta.pop("attempt_unconfirmed", None)
            payment.metadata_ = meta
            payment.provider_reference = result.provider_reference or payment.provider_reference
            payment.payment_page_url = result.payment_page_url
            payment.raw_response = result.raw_response
            payment.raw_request = {
                "method": payment.payment_method, "amount": str(payment.amount),
                "currency": payment.currency, "redacted": True,
            }
            # Single-writer : `_confirm_payment` est l'unique autrice de PAID.
            await self.repository.save(payment)
            await self.repository.add_event(
                payment.id, f"payment.{result.status.lower()}",
                {"ref": reference, "provider_reference": result.provider_reference},
            )
        await self.db.commit()
        return result

    # ─── Callbacks (v2 POST / v3 GET) ─────────────────────────────────────────

    async def handle_mobile_money_callback(self, payload: dict) -> None:
        """Callback Mobile Money v2 (POST). Confirme un paiement APPROVED **uniquement
        après vérification serveur par Transaction Lookup** — le callback n'est ni
        authentifié ni signé, et notre référence est lisible par le payeur via l'API,
        donc il peut être forgé. Même politique fail-safe que la carte (v3)."""
        if not isinstance(payload, dict):
            logger.warning("Callback v2 au format inattendu — ignoré")
            return
        data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
        reference    = str(data.get("transactionReference")
                           or data.get("originatingTransactionId")
                           or data.get("transRefId") or "").strip()
        tx_id        = str(data.get("transactionId") or data.get("transactionRefId") or "")
        mp_status    = str(data.get("status") or data.get("transactionStatus") or "").upper()

        logger.info("Callback v2 référence=%s status=%s tx=%s", reference, mp_status, tx_id)

        if not reference:
            logger.warning("Callback v2 sans référence — ignoré")
            return

        # La réponse MaishaPay porte « originatingTransactionId » = NOTRE référence
        # et « transactionId » = le leur. Le callback peut écho l'un ou l'autre, y
        # compris celle d'une tentative précédente (PIN validé après une relance).
        payment, our_ref = await self.repository.find_by_any_reference(reference)
        if not payment:
            logger.warning("Callback v2 référence=%s introuvable", reference)
            return
        # Verrou : callback en double, ou callback + poll en même temps → une seule
        # confirmation (et un seul e-mail).
        payment = await self.repository.lock(payment)

        payment.raw_response = payload if isinstance(payload, dict) else payment.raw_response

        # CRITICAL (bypass paiement) : le callback v2 n'est ni authentifié ni signé
        # (endpoint public, référence `pay-{uuid}` lisible par le payeur) — un
        # « APPROVED » forgé marquerait PAID sans aucun encaissement et auto-
        # confirmerait la commande (consumer payment.completed). Comme en v3
        # (carte), on ne tranche JAMAIS sur la seule foi du callback : vérification
        # serveur par Transaction Lookup. Lookup indisponible / référence inconnue
        # → on reste PENDING/UNPAID (fail-safe), la réconciliation décidera.
        if not our_ref:
            await self.db.commit()
            return
        if payment.status == PAID:
            # Déjà payé : une AUTRE tentative validée aussi = client débité deux fois
            # (MaishaPay n'annule pas l'ancienne demande quand on en crée une nouvelle).
            await self._check_duplicate(self.mobile_money, payment, our_ref)
            await self.db.commit()
            return

        verified = await self._verify(self.mobile_money, our_ref, payment)
        if verified.status == PAID:
            # Y compris depuis FAILED : l'argent est encaissé (lookup), la commande
            # le reflète (remboursement signalé si elle a été annulée entre-temps).
            ref = verified.provider_reference or payment.provider_reference
            await self._confirm_payment(payment, ref, reference=our_ref)  # commit inclus
        elif verified.status == FAILED and our_ref == payment.transaction_reference \
                and payment.status in ("PENDING", "UNPAID"):
            # Seul l'échec de la tentative EN COURS fait échouer le paiement.
            await self._fail_payment(
                payment, "lookup_declined", reason=f"callback={mp_status}",
            )                                                     # commit inclus
        else:
            # Lookup PENDING ou indisponible (sentinel ERROR → PENDING) : le
            # callback ne suffit pas, on persiste le raw et on reste PENDING.
            logger.warning(
                "Callback v2 non confirmé par lookup (order_id=%s) — reste %s",
                payment.order_id, payment.status,
            )
            await self.db.commit()

    async def handle_card_callback(self, params: dict) -> Payment | None:
        """Callback Carte v3 (GET). N'accepte JAMAIS un callback seul :
        on vérifie le statut réel par Transaction Lookup avant de marquer PAID."""
        status_code = params.get("status")
        description = str(params.get("description") or "").upper()
        tx_ref_id   = str(params.get("transactionRefId") or "").strip()
        operator_ref = str(params.get("operatorRefId") or "").strip()

        logger.info(
            "Callback v3 GET status=%s description=%s transactionRefId=%s",
            status_code, description, tx_ref_id,
        )

        payment, our_ref = None, None
        for candidate in (tx_ref_id, operator_ref):
            # transactionRefId = notre référence (doc), operatorRefId = l'ID MaishaPay ;
            # éventuellement celle d'une tentative précédente.
            if candidate and not payment:
                payment, our_ref = await self.repository.find_by_any_reference(candidate)
        if not payment:
            logger.warning("Callback v3 GET transactionRefId=%s introuvable", tx_ref_id)
            return None
        payment = await self.repository.lock(payment)

        payment.raw_response = {"callback": params}

        if payment.status == PAID:
            if our_ref:
                await self._check_duplicate(self.card, payment, our_ref)
            await self.db.commit()
            return payment

        # Vérification serveur — le callback GET est altérable en transit.
        verified = await self._verify(self.card, our_ref or "", payment)

        if verified.status == PAID:
            # On préfère le transactionId retourné par le lookup (référence fiable)
            # au transactionRefId (potentiellement notre réf — ne pas écraser).
            ref = verified.provider_reference or payment.provider_reference
            await self._confirm_payment(payment, ref, reference=our_ref)  # commit
        elif verified.status == FAILED and our_ref == payment.transaction_reference \
                and payment.status not in ("PAID", "FAILED"):
            await self._fail_payment(payment, "lookup_declined")  # commit
        else:
            logger.warning(
                "Callback v3 GET non confirmé par lookup (order_id=%s) — reste %s",
                payment.order_id, payment.status,
            )
            await self.db.commit()
        return payment

    # ─── Réconciliation par Transaction Lookup ────────────────────────────────

    async def _verify(self, provider, reference: str, payment: Payment):
        """Transaction Lookup + contrôle du montant : un PAID dont le montant ou la
        devise ne correspond pas au paiement attendu n'est pas accepté (reste
        PENDING, signalé dans les logs et metadata_.amount_mismatch)."""
        verified = await provider.verify(reference)
        if verified.status != PAID or getattr(payment, "amount", None) is None:
            return verified
        expected = Decimal(str(payment.amount))
        # Strict : MaishaPay confirme que le lookup renvoie toujours montant et devise
        # (order.cost.amount / currency). Absents = réponse anormale → pas de PAID.
        wrong_currency = verified.currency != (payment.currency or "").upper()
        # CDF envoyé arrondi à l'unité (format_amount) → tolérance d'1 franc
        tolerance = Decimal("1") if (payment.currency or "").upper() == "CDF" else Decimal("0.01")
        too_low = verified.amount is None or verified.amount < expected - tolerance
        if not (wrong_currency or too_low) and verified.amount > expected + tolerance:
            # Le client a payé plus que le prix affiché : compte MaishaPay en mode
            # « frais client » (MaishaPay ajoute ses frais en plus). Paiement accepté
            # (rien ne manque), mais à corriger côté MaishaPay : le prix affiché doit
            # être le prix débité.
            logger.error(
                "SECURITY maishapay_overcharge order_id=%s ref=%s affiché=%s %s débité=%s — "
                "vérifier le mode de frais du compte MaishaPay (doit être « marchand »)",
                payment.order_id, reference, expected, payment.currency, verified.amount,
            )
            meta = dict(payment.metadata_ or {})
            meta["amount_overcharged"] = {"ref": reference, "amount": str(verified.amount)}
            payment.metadata_ = meta
        if wrong_currency or too_low:
            logger.error(
                "Montant MaishaPay incohérent order_id=%s ref=%s attendu=%s %s reçu=%s %s — non confirmé",
                payment.order_id, reference, expected, payment.currency, verified.amount, verified.currency,
            )
            meta = dict(payment.metadata_ or {})
            meta["amount_mismatch"] = {
                "ref": reference, "amount": str(verified.amount), "currency": verified.currency,
                "at": datetime.now(timezone.utc).isoformat(),
            }
            payment.metadata_ = meta
            verified.status = PENDING
        return verified

    async def _open_attempt(self, payment: Payment) -> dict | None:
        """À appeler sous verrou, avant toute nouvelle demande MaishaPay.

        MaishaPay n'annule pas une ancienne demande : on interroge chaque tentative
        récente (Transaction Lookup).
        - l'une a abouti → paiement confirmé, renvoie {"status": PAID} ;
        - l'une est encore en attente → {"status": PENDING, "current", "method",
          "phone", "until"} : pas de nouvelle demande ;
        - toutes échouées / expirées → None : nouvelle demande possible.
        Une tentative n'est libérée que si MaishaPay la dit échouée, ou passé
        _open_window (secours si elle reste « en attente » pour toujours).
        Ne commit pas, sauf confirmation."""
        now = datetime.now(timezone.utc)
        meta = payment.metadata_ or {}
        candidates = []
        # Tentative en cours : une demande a réellement été créée chez MaishaPay
        # (PENDING, ou page carte créée à la commande pour un paiement à la livraison).
        if payment.transaction_reference and (
            payment.status == PENDING
            or (payment.status == "UNPAID" and (payment.provider_reference or payment.payment_page_url))
        ):
            candidates.append({
                "ref": payment.transaction_reference, "current": True,
                "method": payment.payment_method, "phone": payment.phone_number,
                "at": _attempt_started(payment, meta),
                "unconfirmed": bool(meta.get("attempt_unconfirmed")),
            })
        for previous in reversed(meta.get("previous_references") or []):
            at = _parse_dt(previous.get("at"))
            if at and previous.get("ref"):
                candidates.append({
                    "ref": previous["ref"], "current": False,
                    "method": previous.get("method") or payment.payment_method,
                    "phone": previous.get("phone"), "at": at,
                    "unconfirmed": bool(previous.get("unconfirmed")),
                })

        open_attempt = None
        for c in candidates:
            until = c["at"] + _open_window(c["method"], c["unconfirmed"])
            if now >= until:
                continue
            provider = self.card if c["method"] == "CARD" else self.mobile_money
            try:
                verified = await self._verify(provider, c["ref"], payment)
            except Exception as exc:  # noqa: BLE001 — statut inconnu = peut-être encore payable
                logger.warning("Lookup tentative %s impossible: %s", c["ref"], exc)
                verified = None
            if verified is not None and verified.status == PAID:
                await self._confirm_payment(
                    payment, verified.provider_reference or payment.provider_reference,
                    reference=c["ref"],
                )
                return {"status": PAID}
            if (verified is None or verified.status == PENDING) and open_attempt is None:
                open_attempt = {
                    "status": PENDING, "current": c["current"], "method": c["method"],
                    "phone": c["phone"], "until": until,
                }
        return open_attempt

    async def _check_duplicate(self, provider, payment: Payment, reference: str) -> bool:
        """Paiement déjà PAID : la tentative `reference` (autre que celle payée)
        a-t-elle AUSSI été encaissée ? Si oui → double débit enregistré dans
        metadata_.duplicate_charges (à rembourser par l'admin). Ne commit pas."""
        meta = dict(payment.metadata_ or {})
        paid_ref = meta.get("paid_reference") or payment.transaction_reference
        known = {d.get("ref") for d in meta.get("duplicate_charges") or []}
        if not reference or reference == paid_ref or reference in known:
            return False
        verified = await provider.verify(reference)
        if verified.status != PAID:
            return False
        duplicates = list(meta.get("duplicate_charges") or [])
        duplicates.append({
            "ref": reference,
            "provider_ref": verified.provider_reference,
            "amount": str(verified.amount) if verified.amount is not None else str(payment.amount),
            "currency": verified.currency or payment.currency,
            "detected_at": datetime.now(timezone.utc).isoformat(),
            "refunded_at": None,
            "refund_reference": None,
        })
        meta["duplicate_charges"] = duplicates
        payment.metadata_ = meta
        await self.repository.add_event(payment.id, "payment.duplicate_charge", {"ref": reference})
        logger.error(
            "DOUBLE DÉBIT order_id=%s payée par %s, encaissée aussi par %s — remboursement requis",
            payment.order_id, paid_ref, reference,
        )
        await self._send_duplicate_email(payment, duplicates[-1])
        await self._alert_admins_duplicate(payment, duplicates[-1])
        return True

    async def _alert_admins_duplicate(self, payment: Payment, duplicate: dict) -> None:
        """Alerte e-mail aux admins : un client attend son remboursement."""
        if not settings.ADMIN_ALERT_EMAILS:
            return
        meta = payment.metadata_ or {}
        try:
            await publish_notification_request({
                "event_type": "payment.duplicate_charge_admin",
                "template_key": "admin_duplicate_charge",
                "locale": "fr",
                "channels": ["email"],
                "recipients": {"email": list(settings.ADMIN_ALERT_EMAILS)},
                "variables": {
                    "order_number": payment.order_code or str(payment.order_id)[-8:].upper(),
                    "amount": duplicate["amount"],
                    "currency": duplicate["currency"],
                    "method": "Carte bancaire" if payment.payment_method == "CARD" else "Mobile Money",
                    "customer_name": meta.get("customer_name") or "Client",
                    "customer_contact": payment.phone_number or meta.get("customer_email") or "—",
                    "provider_ref": duplicate.get("provider_ref") or duplicate["ref"],
                    "admin_link": f"{settings.FRONTEND_URL}/admin/finances",
                },
            })
        except Exception as exc:  # noqa: BLE001 — le cas reste visible dans Finances
            logger.warning("Alerte admin double débit non envoyée order_id=%s: %s", payment.order_id, exc)

    async def _send_duplicate_email(self, payment: Payment, duplicate: dict) -> None:
        """Prévient le client qu'il a été débité deux fois et sera remboursé."""
        meta = payment.metadata_ or {}
        email = meta.get("customer_email")
        if not email:
            return
        try:
            await publish_notification_request({
                "event_type": "payment.duplicate_charge",
                "template_key": "payment_duplicate",
                "locale": "fr",
                "channels": ["email"],
                "recipients": {"email": [email]},
                "variables": {
                    "customer_name": meta.get("customer_name") or "Client",
                    "order_number": payment.order_code or str(payment.order_id)[-8:].upper(),
                    "amount": duplicate["amount"],
                    "currency": duplicate["currency"],
                    "method": "carte bancaire" if payment.payment_method == "CARD" else "Mobile Money",
                },
            })
        except Exception as exc:  # noqa: BLE001 — l'admin voit le cas dans Finances
            logger.warning("E-mail double débit non envoyé order_id=%s: %s", payment.order_id, exc)

    def other_references(self, payment: Payment) -> list[str]:
        """Toutes nos références de ce paiement sauf celle qui l'a payé."""
        meta = payment.metadata_ or {}
        paid_ref = meta.get("paid_reference") or payment.transaction_reference
        refs = [payment.transaction_reference] + [p.get("ref") for p in meta.get("previous_references") or []]
        return [r for r in dict.fromkeys(refs) if r and r != paid_ref]

    async def _maybe_reconcile(self, payment: Payment, force: bool = False) -> None:
        """Vérifie le statut réel d'un paiement PENDING via Transaction Lookup.

        Le callback MaishaPay peut ne jamais arriver (callbackUrl placeholder en
        dev, réseau, lien non cliquable…). La réconciliation — déclenchée sur les
        chemins de lecture (poll checkout, page /paiement) — interroge MaishaPay
        directement : si la collecte a abouti côté marchand (dashboard SUCCESS),
        on passe à PAID sans attendre le callback. Idempotente et throttlée.
        """
        if payment.status != PENDING or not payment.transaction_reference:
            return

        # Copie : modifier le dict sur place ne serait pas enregistré par SQLAlchemy
        meta = dict(payment.metadata_ or {})
        last = meta.get("last_reconcile_at")
        if last and not force:
            try:
                last_dt = datetime.fromisoformat(last)
                if datetime.now(timezone.utc) - last_dt < timedelta(
                    seconds=settings.RECONCILE_INTERVAL_SECONDS
                ):
                    return  # throttle : pas de lookup à chaque poll (5s)
            except (TypeError, ValueError):
                pass

        provider = self.card if payment.payment_method == "CARD" else self.mobile_money
        verified_ref = started_ref = payment.transaction_reference
        try:
            verified = await self._verify(provider, payment.transaction_reference, payment)
            if verified.status != PAID:
                # Une tentative précédente a-t-elle finalement abouti ?
                for previous in reversed(meta.get("previous_references") or []):
                    older = await self._verify(provider, previous["ref"], payment)
                    if older.status == PAID:
                        verified, verified_ref = older, previous["ref"]
                        break
        except Exception as exc:
            logger.warning(
                "Réconciliation lookup échouée order_id=%s: %s",
                payment.order_id, exc,
            )
            return

        # Verrou puis relecture : une relance ou un callback a pu passer pendant le
        # lookup. On repart des données à jour (sinon on effacerait leur metadata_).
        payment = await self.repository.lock(payment)
        meta = dict(payment.metadata_ or {})
        # On mémorise la date même sans changement pour ne pas re-lookuper à chaque poll.
        meta["last_reconcile_at"] = datetime.now(timezone.utc).isoformat()
        if verified.status != PAID and payment.transaction_reference != started_ref:
            verified.status = PENDING   # nouvelle tentative lancée entre-temps : rien à trancher

        if verified.status == PAID and payment.status in ("PENDING", "UNPAID"):
            await self._confirm_payment(
                payment, verified.provider_reference or payment.provider_reference,
                reference=verified_ref,
            )  # commit inclus
        elif verified.status == FAILED and payment.status not in ("PAID", "FAILED"):
            await self._fail_payment(payment, "reconcile_declined")  # commit inclus
        else:
            # Reste PENDING (lookup PENDING ou indisponible) : on persiste le throttle.
            payment.metadata_ = meta
            await self.repository.save(payment)
            await self.db.commit()

    # ─── Confirmation / échec communs (idempotents) ───────────────────────────

    async def _confirm_payment(
        self, payment: Payment, provider_reference: str | None = None,
        reference: str | None = None,
    ) -> bool:
        """Marque PAID, publie payment.completed (+ email client). Idempotent.
        `reference` : NOTRE référence de la tentative payée (défaut : la tentative
        en cours) — sert à reconnaître un double débit sur une autre tentative."""
        if payment.status == PAID:
            return False

        if provider_reference:
            payment.provider_reference = provider_reference
        payment.metadata_ = {
            **(payment.metadata_ or {}),
            "paid_reference": reference or payment.transaction_reference,
        }
        payment.status = PAID
        payment.paid_at = datetime.now(timezone.utc)
        await self.repository.save(payment)
        await self.repository.add_event(payment.id, "payment.paid")
        await self.db.commit()

        logger.info("Paiement confirmé order_id=%s", payment.order_id)
        await publish_event("payment.completed", {
            "order_id": payment.order_id,
            "payment_id": payment.id,
            "amount": str(payment.amount),
            "currency": payment.currency,
            # Mode réellement utilisé (choisi sur le lien pour un paiement à la livraison)
            "payment_method": payment.payment_method,
            "operator": payment.operator,
            "card_type": (payment.metadata_ or {}).get("card_type"),
        })
        await self._send_status_email(payment, "confirmed")
        return True

    async def _fail_payment(
        self, payment: Payment, event_reason: str, reason: str = ""
    ) -> bool:
        """Marque FAILED, publie payment.failed (+ email). Idempotent."""
        if payment.status in (PAID, FAILED):
            return False

        payment.status = FAILED
        await self.repository.save(payment)
        await self.repository.add_event(
            payment.id, "payment.failed",
            {"reason": reason or event_reason},
        )
        await self.db.commit()

        logger.info("Paiement FAILED order_id=%s (%s)", payment.order_id, event_reason)
        await publish_event("payment.failed", {
            "order_id": payment.order_id,
            "payment_id": payment.id,
        })
        await self._send_status_email(payment, "failed")
        return True

    async def _send_status_email(self, payment: Payment, kind: str) -> None:
        """Email de confirmation (kind='confirmed') ou d'échec ('failed') au client."""
        meta = getattr(payment, "metadata_", None) or {}
        customer_email = meta.get("customer_email")
        if not customer_email:
            return
        customer_name = meta.get("customer_name") or "Client"
        order_number = payment.order_code or str(payment.order_id)[-8:].upper()

        if kind == "confirmed":
            event_type, template = "payment.confirmed", "payment_confirmed"
        else:
            event_type, template = "payment.failed", "payment_failed"

        await publish_notification_request({
            "event_type": event_type,
            "template_key": template,
            "locale": "fr",
            "channels": ["email"],
            "recipients": {"email": [customer_email]},
            "variables": {
                "customer_name": customer_name,
                "customer_email": customer_email,
                "order_number": order_number,
                "amount": str(payment.amount),
                "currency": payment.currency,
                "operator": payment.operator or "",
            },
        })

    # ─── Divers ───────────────────────────────────────────────────────────────

    async def _fetch_owner_email(self, tenant_id: int) -> str | None:
        """Récupère l'email de l'owner via le service tenant (non bloquant)."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    f"{settings.TENANT_URL}/tenants/{tenant_id}/notification-contact",
                    headers={"X-Internal-Api-Key": settings.INTERNAL_API_KEY},
                )
                if resp.status_code == 200:
                    return resp.json().get("owner_email")
        except Exception as exc:
            logger.warning(
                "Impossible de récupérer l'email owner tenant_id=%s: %s",
                tenant_id, exc,
            )
        return None

    def _check_access(self, payment: Payment, actor: dict) -> None:
        role = actor.get("role")
        if role == "admin":
            return
        user_id = str(actor.get("user_id", ""))
        # Fail-closed (fix LOW) : un paiement sans user_id (guest / lien de
        # paiement) est réservé à son flux spécifique (token) et à l'admin.
        # Avant, `payment.user_id` falsy passait systématiquement → n'importe
        # quel utilisateur authentifié pouvait lire le montant / téléphone /
        # order_id d'un paiement guest.
        if not payment.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Accès refusé",
            )
        if payment.user_id != user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Accès refusé",
            )
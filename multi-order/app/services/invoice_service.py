"""Factures PDF des commandes payées.

Modèle place de marché : la facture est émise par Zariha au nom et pour le
compte de la boutique (le vendeur). Numéro séquentiel définitif (FA-AAAA-000001)
attribué à la première émission ; les montants et libellés viennent des
instantanés figés de la commande, la facture est donc reproductible à l'identique.
"""
import base64
from datetime import datetime, timezone
from decimal import Decimal
from html import escape
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging import logger
from app.core.tenant_client import TenantClient, TenantInvoiceProfile
from app.db.models.invoice import Invoice
from app.db.models.order import Order

ASSETS = Path(__file__).resolve().parent.parent / "invoices"
MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
          "septembre", "octobre", "novembre", "décembre"]
THIN_SPACE = "\u202f"  # séparateur de milliers (espace fine insécable)
NBSP = "\u00a0"
METHOD_LABELS = {"card": "Carte bancaire", "mobile_money": "Mobile Money"}
OPERATORS = {"mpesa": "M-Pesa", "airtel": "Airtel Money", "orange": "Orange Money", "africell": "Afrimoney"}


# ─── Formatage ───────────────────────────────────────────────────────────────

def money(value, currency: str) -> str:
    """1 234,50 USD (espaces fines insécables, virgule décimale)."""
    amount = Decimal(str(value or 0)).quantize(Decimal("0.01"))
    integer, decimals = f"{abs(amount):,.2f}".split(".")
    sign = "−" if amount < 0 else ""
    return f"{sign}{integer.replace(',', THIN_SPACE)},{decimals}{NBSP}{escape(currency or '')}"


def long_date(value: datetime | None) -> str:
    if not value:
        return "—"
    return f"{value.day} {MONTHS[value.month - 1]} {value.year}"


def _event_date(order: Order, event_type: str, triggered_by: str | None = None):
    dates = [
        e.created_at for e in (order.events or [])
        if e.event_type == event_type and e.created_at and (triggered_by is None or e.triggered_by == triggered_by)
    ]
    return max(dates) if dates else None


def _payment_details(order: Order) -> tuple[str, datetime | None]:
    """Moyen de paiement lisible et date d'encaissement."""
    method = order.payment_method if isinstance(order.payment_method, dict) else {}
    if order.payment_timing == "PAY_ON_DELIVERY" and not method.get("method"):
        return "Espèces à la livraison", _event_date(order, "DELIVERED")
    kind = method.get("method")
    label = METHOD_LABELS.get(kind, "Paiement en ligne")
    if kind == "card" and method.get("card_type"):
        label += f" ({str(method['card_type']).capitalize()})"
    if kind == "mobile_money" and method.get("operator"):
        label += f" ({OPERATORS.get(method['operator'], method['operator'])})"
    if order.payment_timing == "PAY_ON_DELIVERY":
        label += " — à la livraison"
    # PAID : heure du paiement ; CONFIRMED par payment-service : anciennes commandes
    # (auto-confirmées avant le 2026-11-16).
    paid_at = (
        _event_date(order, "PAID")
        or _event_date(order, "CONFIRMED", "payment-service")
        or _event_date(order, "DELIVERED")
    )
    return label, paid_at


def _address_lines(snapshot) -> list[str]:
    if not isinstance(snapshot, dict):
        return []
    street = " ".join(str(p) for p in [snapshot.get("number"), snapshot.get("street") or snapshot.get("address") or snapshot.get("line1")] if p)
    city = " ".join(str(p) for p in [snapshot.get("postal_code"), snapshot.get("city")] if p)
    commune = f"Commune de {snapshot['commune']}" if snapshot.get("commune") else None
    lines = [snapshot.get("name"), street, commune, city, snapshot.get("province"), snapshot.get("country")]
    return [str(line) for line in lines if line]


def _options(item) -> str:
    attrs = item.selected_attributes or {}
    if isinstance(attrs, dict):
        return " · ".join(f"{k} : {v}" for k, v in attrs.items())
    return ""


def _qr_data_uri(url: str) -> str:
    import segno

    svg = segno.make(url, error="m").svg_inline(scale=3, border=0, dark="#1C1917")
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


# ─── Service ─────────────────────────────────────────────────────────────────

class InvoiceService:
    def __init__(self, db: AsyncSession, tenants: TenantClient | None = None):
        self.db = db
        self.tenants = tenants or TenantClient()

    async def get_or_issue(self, order: Order) -> Invoice:
        """Numéro définitif, attribué une seule fois (concurrence gérée par
        l'unicité sur order_id)."""
        if order.payment_status != "PAID":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="La facture est disponible une fois la commande payée",
            )
        existing = (await self.db.execute(select(Invoice).where(Invoice.order_id == order.id))).scalar_one_or_none()
        if existing:
            return existing
        seq = (await self.db.execute(text("SELECT nextval('invoice_number_seq')"))).scalar_one()
        now = datetime.now(timezone.utc)
        invoice = Invoice(order_id=order.id, number=f"FA-{now.year}-{seq:06d}", issued_at=now)
        self.db.add(invoice)
        try:
            await self.db.commit()
        except IntegrityError:
            await self.db.rollback()
            return (await self.db.execute(select(Invoice).where(Invoice.order_id == order.id))).scalar_one()
        logger.info("facture émise number=%s order_id=%s", invoice.number, order.id)
        return invoice

    async def render_pdf(self, order: Order) -> tuple[str, bytes]:
        invoice = await self.get_or_issue(order)
        seller = await self.tenants.get_invoice_profile(order.tenant_id)
        html = build_invoice_html(order, invoice, seller)
        from weasyprint import HTML

        pdf = HTML(string=html, base_url=str(ASSETS)).write_pdf()
        return invoice.number, pdf


def build_invoice_html(order: Order, invoice: Invoice, seller: TenantInvoiceProfile | None) -> str:
    e = escape
    cur = order.currency
    customer = order.customer_snapshot or {}
    method_label, paid_at = _payment_details(order)
    verify_url = f"{settings.site_url.rstrip('/')}/orders/track?code={order.order_code}"
    shop_name = (seller.name if seller else None) or order.tenant_name_snapshot

    seller_lines = [f'<p class="party-name">{e(shop_name)}</p>']
    if seller and seller.owner_name:
        seller_lines.append(f"<p>{e(seller.owner_name)}</p>")
    if seller and seller.rccm_number:
        seller_lines.append(f'<p>RCCM : {e(seller.rccm_number)}</p>')
    if seller and seller.phone:
        seller_lines.append(f"<p>{e(seller.phone)}</p>")
    if seller and seller.email:
        seller_lines.append(f"<p>{e(seller.email)}</p>")
    seller_lines.append('<p class="muted">Vendeur sur Zariha</p>')

    buyer_name = " ".join(p for p in [customer.get("first_name"), customer.get("last_name")] if p) or "Client"
    buyer_lines = [f'<p class="party-name">{e(buyer_name)}</p>']
    for key in ("email", "phone"):
        if customer.get(key):
            buyer_lines.append(f"<p>{e(str(customer[key]))}</p>")
    if not order.user_id:
        buyer_lines.append('<p class="muted">Commande sans compte</p>')

    if order.delivery_method == "PICKUP":
        delivery_title, delivery_lines = "Retrait en boutique", _address_lines(order.pickup_snapshot)
    else:
        delivery_title, delivery_lines = "Livraison à domicile", _address_lines(order.address_snapshot)
    delivery_html = "".join(f"<p>{e(line)}</p>" for line in delivery_lines) or '<p class="muted">—</p>'

    rows = []
    for idx, item in enumerate(order.items or [], start=1):
        options = _options(item)
        rows.append(
            "<tr>"
            f'<td class="num">{idx}</td>'
            f'<td><span class="item-name">{e(item.title_snapshot)}</span>'
            f'{f"<br><span class=item-opt>{e(options)}</span>" if options else ""}'
            f'<br><span class="item-ref">Réf. {e(str(item.product_id)[:8].upper())}</span></td>'
            f'<td class="right">{item.qty}</td>'
            f'<td class="right">{money(item.unit_price_snapshot, cur)}</td>'
            f'<td class="right strong">{money(item.line_total, cur)}</td>'
            "</tr>"
        )

    fee = Decimal(str(order.delivery_fee or 0))
    # Frais de service (paiement MaishaPay + Zariha) déjà inclus dans les prix affichés.
    service_fee = Decimal(str(getattr(order, "service_fee_amount", None) or 0))
    service_fee_row = (
        f'\n    <tr><td>dont frais de service (paiement et plateforme)</td>'
        f'<td class="right">{money(service_fee, cur)}</td></tr>'
        if service_fee else ""
    )
    return f"""<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<title>Facture {e(invoice.number)}</title>
<style>{(ASSETS / "invoice.css").read_text(encoding="utf-8")}</style>
</head><body>

<table class="footer"><tr>
  <td class="footer-text">
    Facture émise par Zariha au nom et pour le compte de <strong>{e(shop_name)}</strong>, vendeur des articles.
    Zariha agit en qualité d'intermédiaire de place de marché et a encaissé le paiement pour le compte du vendeur.<br>
    Document établi électroniquement, valable sans signature. Vérification : {e(verify_url)}
  </td>
  <td class="footer-qr"><img class="qr" src="{_qr_data_uri(verify_url)}" alt=""></td>
</tr></table>

<header class="top">
  <div>
    <div class="brand">Zariha</div>
    <div class="tagline">La marketplace des boutiques indépendantes</div>
  </div>
  <div class="doc">
    <div class="doc-title">Facture</div>
    <div class="doc-number">N° {e(invoice.number)}</div>
  </div>
</header>

<section class="meta">
  <div><span>Date d'émission</span>{long_date(invoice.issued_at)}</div>
  <div><span>Commande</span>#{e(order.order_code)}</div>
  <div><span>Date de commande</span>{long_date(order.created_at)}</div>
  <div><span>Date de paiement</span>{long_date(paid_at)}</div>
</section>

<section class="parties">
  <div class="party"><h3>Vendeur</h3>{"".join(seller_lines)}</div>
  <div class="party"><h3>Facturé à</h3>{"".join(buyer_lines)}</div>
  <div class="party"><h3>{e(delivery_title)}</h3>{delivery_html}</div>
</section>

<table class="items">
  <thead><tr>
    <th class="num">#</th><th>Désignation</th><th class="right">Qté</th>
    <th class="right">Prix unitaire</th><th class="right">Montant</th>
  </tr></thead>
  <tbody>{"".join(rows)}</tbody>
</table>

<section class="bottom">
  <div class="payment">
    <h3>Règlement</h3>
    <p><span>Moyen</span>{e(method_label)}</p>
    <p><span>Encaissé le</span>{long_date(paid_at)}</p>
    <p><span>Devise</span>{e(cur)}</p>
    <div class="stamp">Payée</div>
  </div>
  <table class="totals">
    <tr><td>Sous-total</td><td class="right">{money(order.subtotal, cur)}</td></tr>
    <tr><td>Frais de livraison</td><td class="right">{money(fee, cur) if fee else "Offerts"}</td></tr>
    <tr class="grand"><td>Total</td><td class="right">{money(order.total, cur)}</td></tr>{service_fee_row}
    <tr><td>Montant réglé</td><td class="right">{money(order.total, cur)}</td></tr>
    <tr class="due"><td>Reste à payer</td><td class="right">{money(0, cur)}</td></tr>
  </table>
</section>

<p class="thanks">Merci pour votre achat auprès de {e(shop_name)}.</p>
</body></html>"""

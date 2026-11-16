"""Public de chaque e-mail : décide l'adresse de réponse et le contact affiché.

- client  → support@ (questions, commandes)
- vendeur → owner@ (boutique, candidature, versements)
- réclamation / remboursement (client ou vendeur) → refund@
- admin   → admin@ (alertes internes)
"""
from app.core.config import settings

SELLER_TEMPLATES = frozenset({
    "tenant_created",
    "tenant_order_received",
    "tenant_refund_request",
    "tenant_status_changed",
    "payment_link_owner",
    "shop_application_received",
    "shop_application_approved",
    "shop_application_rejected",
    "user_owner_enabled",
})


REFUND_TEMPLATES = frozenset({"tenant_refund_request"})


def audience(template_key: str) -> str:
    if template_key.startswith("refund_") or template_key in REFUND_TEMPLATES:
        return "refund"
    if template_key.startswith("admin_"):
        return "admin"
    if template_key in SELLER_TEMPLATES or template_key.startswith("tenant_"):
        return "seller"
    return "customer"


def contact_email(template_key: str) -> str:
    """Adresse de contact affichée en bas de l'e-mail et utilisée pour « Répondre »."""
    who = audience(template_key)
    if who == "admin":
        return settings.admin_email or settings.support_email
    if who == "refund":
        return settings.refund_email or settings.support_email
    if who == "seller":
        return settings.seller_support_email or settings.support_email
    return settings.support_email

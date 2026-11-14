"""Client HTTP vers le service payment — appels internes uniquement."""
import logging
import os

import httpx

logger = logging.getLogger("payment_client")

PAYMENT_URL = os.getenv("PAYMENT_SERVICE_URL", "http://payment_api:9006")
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")


class PaymentServiceUnavailable(Exception):
    pass


async def fetch_order_payment_status(order_id: str) -> dict:
    """{status, last_activity_at} du paiement de la commande, vérifié chez MaishaPay.

    Lève PaymentServiceUnavailable si le service ne répond pas : l'appelant ne
    doit alors rien décider (on ne peut pas savoir si le client a payé)."""
    url = f"{PAYMENT_URL}/v1/internal/payments/order/{order_id}/status"
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, headers={"X-Internal-Api-Key": INTERNAL_API_KEY})
    except httpx.HTTPError as exc:
        raise PaymentServiceUnavailable(str(exc)) from exc
    if resp.status_code != 200:
        raise PaymentServiceUnavailable(f"status={resp.status_code}")
    return resp.json()

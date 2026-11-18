"""Client HTTP vers le service catalog — appels internes uniquement."""
import logging
import os

import httpx

logger = logging.getLogger("catalog_client")

CATALOG_URL = os.getenv("CATALOG_URL", "http://multi_catalog:9002/v1")
INTERNAL_API_KEY = os.getenv("INTERNAL_API_KEY", "")


async def restore_stock(items: list[dict]) -> None:
    """Réincrémente le stock pour chaque produit après annulation d'une commande.
    items: list of {product_id: str, qty: int, variant_id?: str}
    Appel best-effort : les erreurs sont loguées mais ne font pas échouer l'annulation.
    """
    if not items:
        return
    url = f"{CATALOG_URL}/internal/products/stock/restore"
    payload = [
        {
            "product_id": str(i["product_id"]),
            "qty": i["qty"],
            **({"variant_id": str(i["variant_id"])} if i.get("variant_id") else {}),
        }
        for i in items
    ]
    headers = {"X-Internal-Api-Key": INTERNAL_API_KEY}
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(url, json=payload, headers=headers)
        if response.status_code >= 400:
            logger.warning(
                f"Stock restore returned status={response.status_code}: {response.text}"
            )
        else:
            logger.info(f"Stock restored for {len(items)} product(s)")
    except httpx.RequestError as exc:
        logger.warning(f"Stock restore request failed: {exc}")

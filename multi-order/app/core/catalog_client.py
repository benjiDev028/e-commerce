"""Client HTTP vers le service catalog — appels internes uniquement."""
import logging
import os

import httpx

logger = logging.getLogger("catalog_client")

CATALOG_URL = os.getenv("CATALOG_URL", "http://multi_catalog:9002/v1")


async def restore_stock(items: list[dict]) -> None:
    """Réincrémente le stock pour chaque produit après annulation d'une commande.
    items: list of {product_id: str, qty: int}
    Appel best-effort : les erreurs sont loguées mais ne font pas échouer l'annulation.
    """
    if not items:
        return
    url = f"{CATALOG_URL}/internal/products/stock/restore"
    payload = [{"product_id": str(i["product_id"]), "qty": i["qty"]} for i in items]
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(url, json=payload)
        if response.status_code >= 400:
            logger.warning(
                f"Stock restore returned status={response.status_code}: {response.text}"
            )
        else:
            logger.info(f"Stock restored for {len(items)} product(s)")
    except httpx.RequestError as exc:
        logger.warning(f"Stock restore request failed: {exc}")

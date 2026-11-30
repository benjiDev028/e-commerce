from decimal import Decimal
from typing import Any, Optional
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from app.core.config import settings
from app.core.logging import logger


class CatalogProductVariantSnapshot(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    attrs: dict[str, Any]
    stock: int
    price: Decimal | None = None


class CatalogProductSnapshot(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: UUID
    tenant_id: int
    title: str
    price: Decimal
    currency: str
    stock: int
    status: str
    main_image: Optional[str] = None
    # Photos avec leur valeur d'option (ex. "Rose") pour l'image de la variante
    images: list[dict[str, Any]] = Field(default_factory=list)
    attributes: list[dict[str, Any]] = Field(default_factory=list)
    variants: list[CatalogProductVariantSnapshot] = Field(default_factory=list)


class CatalogClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.catalog_url).rstrip("/")

    async def get_active_product(self, product_id: UUID) -> CatalogProductSnapshot:
        url = f"{self.base_url}/products/{product_id}"

        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(url)
        except httpx.RequestError as exc:
            logger.error(f"Catalog request failed product_id={product_id}: {exc}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Le catalogue est momentanément indisponible. Réessayez dans un instant.",
            ) from exc

        if response.status_code == status.HTTP_404_NOT_FOUND:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Produit introuvable : il a peut-être été retiré de la vente.",
            )

        if response.status_code >= 400:
            logger.error(
                f"Catalog error product_id={product_id} status={response.status_code}"
            )
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Le catalogue ne répond pas correctement. Réessayez dans un instant.",
            )

        product = CatalogProductSnapshot.model_validate(response.json())

        if product.status != "ACTIVE":
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Produit introuvable : il a peut-être été retiré de la vente.",
            )

        return product

    async def decrement_stock_batch(self, items: list[dict]) -> None:
        """items: [{"product_id": str, "qty": int, "variant_id"?: str}] — bloquant, lève une exception en cas d'échec."""
        url = f"{self.base_url}/internal/products/stock/decrement"
        payload = [
            {
                "product_id": str(i["product_id"]),
                "qty": i["qty"],
                **({"variant_id": str(i["variant_id"])} if i.get("variant_id") else {}),
            }
            for i in items
        ]
        headers = {"X-Internal-Api-Key": settings.internal_api_key}
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.post(url, json=payload, headers=headers)
        except httpx.RequestError as exc:
            logger.error(f"Stock decrement request failed: {exc}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Le catalogue est momentanément indisponible : votre commande n'a pas été passée. Réessayez dans un instant.",
            ) from exc

        if response.status_code == status.HTTP_409_CONFLICT:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=response.json().get("detail", "Insufficient stock"),
            )
        if response.status_code >= 400:
            logger.error(f"Stock decrement failed status={response.status_code}: {response.text}")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Le stock n'a pas pu être mis à jour. Réessayez dans un instant.",
            )

    async def restore_stock_batch(self, items: list[dict]) -> None:
        """Restaure le stock (rollback) — best-effort, ne bloque pas en cas d'échec."""
        url = f"{self.base_url}/internal/products/stock/restore"
        payload = [
            {
                "product_id": str(i["product_id"]),
                "qty": i["qty"],
                **({"variant_id": str(i["variant_id"])} if i.get("variant_id") else {}),
            }
            for i in items
        ]
        headers = {"X-Internal-Api-Key": settings.internal_api_key}
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.post(url, json=payload, headers=headers)
            if response.status_code >= 400:
                logger.error(f"Stock restore failed status={response.status_code}: {response.text}")
        except httpx.RequestError as exc:
            logger.error(f"Stock restore request failed: {exc}")

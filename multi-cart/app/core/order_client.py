from decimal import Decimal
from datetime import datetime, timedelta, timezone
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from jose import jwt
from pydantic import BaseModel, ConfigDict

from app.core.config import settings
from app.core.logging import logger


class CreatedOrder(BaseModel):
    model_config = ConfigDict(extra="ignore")

    order_id: UUID
    status: str


class OrderClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.order_url).rstrip("/")

    async def create_order(self, payload: dict) -> CreatedOrder:
        url = f"{self.base_url}/orders"

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                response = await client.post(
                    url,
                    json=_json_safe(payload),
                    headers={"Authorization": f"Bearer {_create_service_token()}"},
                )
        except httpx.RequestError as exc:
            logger.error(f"Order create request failed: {exc}")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Order service unavailable",
            ) from exc

        if response.status_code >= 400:
            logger.error(f"Order create failed status={response.status_code}")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Order creation failed",
            )

        data = response.json()
        if "order_id" not in data and "id" in data:
            data["order_id"] = data["id"]
        return CreatedOrder.model_validate(data)

    async def cancel_order(self, order_id: UUID) -> None:
        url = f"{self.base_url}/orders/{order_id}"

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                response = await client.delete(url)
        except httpx.RequestError as exc:
            logger.error(f"Order rollback request failed order_id={order_id}: {exc}")
            return

        if response.status_code >= 400:
            logger.error(
                f"Order rollback failed order_id={order_id} status={response.status_code}"
            )


def _json_safe(value):
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, list):
        return [_json_safe(item) for item in value]
    if isinstance(value, dict):
        return {key: _json_safe(item) for key, item in value.items()}
    return value


def _create_service_token() -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": "cart-service",
        "type": "service",
        "scopes": ["orders:create", "orders:rollback"],
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=5)).timestamp()),
        "iss": settings.service_jwt_issuer,
        "aud": settings.service_jwt_audience,
    }
    return jwt.encode(
        payload,
        settings.service_jwt_secret,
        algorithm=settings.jwt_algorithm,
    )

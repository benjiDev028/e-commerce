from uuid import uuid4

from fastapi import FastAPI, HTTPException, Response, status
from pydantic import BaseModel, ConfigDict


app = FastAPI(title="multi-order service")
orders: dict[str, dict] = {}


class OrderCreateRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    cart_id: str
    user_id: str
    tenant_id: int
    tenant_name: str
    subtotal: float
    currency: str
    items_snapshot: list[dict]


class OrderCreateResponse(BaseModel):
    order_id: str
    status: str


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/health")
async def v1_health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/orders", response_model=OrderCreateResponse, status_code=status.HTTP_201_CREATED)
async def create_order(data: OrderCreateRequest) -> OrderCreateResponse:
    payload = data.model_dump()
    pickup_info = payload.get("pickup_info") or {}
    if pickup_info.get("force_fail_tenant_id") == data.tenant_id:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Forced order failure",
        )

    order_id = str(uuid4())
    orders[order_id] = payload
    orders[order_id]["status"] = "PENDING"
    return OrderCreateResponse(order_id=order_id, status="PENDING")


@app.delete("/orders/{order_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_order(order_id: str) -> Response:
    if order_id not in orders:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found",
        )

    orders[order_id]["status"] = "CANCELLED"
    return Response(status_code=status.HTTP_204_NO_CONTENT)

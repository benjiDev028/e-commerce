from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class CartItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cart_id: UUID
    tenant_id: UUID
    product_id: UUID
    qty: int
    unit_price_snapshot: float
    title_snapshot: str
    currency: str
    created_at: datetime

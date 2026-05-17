from datetime import datetime
from typing import List
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.db.schemas.cart_item import CartItemRead


class CartRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID | None
    cart_token: str | None
    status: str
    items: List[CartItemRead] = Field(default_factory=list)
    created_at: datetime

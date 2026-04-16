from pydantic import BaseModel, Field
import uuid

from app.enums.product_status import ProductStatus


class ProductStatusUpdate(BaseModel):
    status: ProductStatus
    reason: str = Field(min_length=1, max_length=500)


class ProductAdminStatusResponse(BaseModel):
    id: uuid.UUID
    status: ProductStatus

    model_config = {"from_attributes": True}

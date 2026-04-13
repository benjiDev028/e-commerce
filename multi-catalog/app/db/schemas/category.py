# app/db/schemas/category.py

from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import uuid


class CategoryCreate(BaseModel):
    name: str
    parent_id: Optional[uuid.UUID] = None
    is_active: bool = True


class CategoryRead(BaseModel):
    id: uuid.UUID
    name: str
    parent_id: Optional[uuid.UUID] = None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}

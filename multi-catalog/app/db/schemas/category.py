# app/db/schemas/category.py

from __future__ import annotations
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import uuid


class CategoryCreate(BaseModel):
    name: str
    parent_id: Optional[uuid.UUID] = None
    is_active: bool = True


class CategoryUpdate(BaseModel):
    name: Optional[str] = None
    is_active: Optional[bool] = None


class CategoryRead(BaseModel):
    id: uuid.UUID
    name: str
    parent_id: Optional[uuid.UUID] = None
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class CategoryTreeNode(BaseModel):
    id: uuid.UUID
    name: str
    parent_id: Optional[uuid.UUID] = None
    children: list[CategoryTreeNode] = []

    model_config = {"from_attributes": True}


CategoryTreeNode.model_rebuild()

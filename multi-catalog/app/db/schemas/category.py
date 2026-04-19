# app/db/schemas/category.py

from __future__ import annotations
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
import uuid


# ─── Catégories ────────────────────────────────────────────────────────────────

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


# ─── Attributs de catégorie ────────────────────────────────────────────────────

class CategoryAttributeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    type: str = Field(pattern="^(size|color|number|other)$")
    values: list[str] = Field(min_length=1)
    position: int = Field(ge=0, default=0)


class CategoryAttributeUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=50)
    type: Optional[str] = Field(None, pattern="^(size|color|number|other)$")
    values: Optional[list[str]] = Field(None, min_length=1)
    position: Optional[int] = Field(None, ge=0)


class CategoryAttributeRead(BaseModel):
    id: uuid.UUID
    category_id: uuid.UUID
    name: str
    type: str
    values: list[str]
    position: int

    model_config = {"from_attributes": True}


# app/db/schemas/category.py

from __future__ import annotations
from pydantic import BaseModel, Field, field_validator, model_validator
from typing import Optional
from datetime import datetime
import uuid


# ─── Catégories ────────────────────────────────────────────────────────────────

class SizeGuide(BaseModel):
    """Tableau de correspondance : 1re colonne = la taille, puis les mesures."""
    unit: str = Field(default="cm", pattern="^(cm|in|EU|US|UK|—)$")
    columns: list[str] = Field(min_length=2, max_length=8)
    rows: list[list[str]] = Field(min_length=1, max_length=30)
    notes: Optional[str] = Field(None, max_length=1500)

    @field_validator("columns")
    @classmethod
    def clean_columns(cls, v: list[str]) -> list[str]:
        cleaned = [c.strip() for c in v]
        if any(not c or len(c) > 40 for c in cleaned):
            raise ValueError("Chaque colonne doit avoir un intitulé (40 caractères max)")
        return cleaned

    @model_validator(mode="after")
    def rows_match_columns(self):
        width = len(self.columns)
        rows = [[(cell or "").strip()[:40] for cell in row] for row in self.rows]
        if any(len(row) != width for row in rows):
            raise ValueError("Chaque ligne doit avoir une valeur par colonne")
        if any(not row[0] for row in rows):
            raise ValueError("La première colonne (taille) est obligatoire sur chaque ligne")
        self.rows = rows
        self.notes = (self.notes or "").strip() or None
        return self


class CategoryCreate(BaseModel):
    name: str
    parent_id: Optional[uuid.UUID] = None
    is_active: bool = True


class CategoryUpdate(BaseModel):
    name: Optional[str] = None
    is_active: Optional[bool] = None
    # Envoyer null explicitement pour supprimer le guide
    size_guide: Optional[SizeGuide] = None


class CategoryRead(BaseModel):
    id: uuid.UUID
    name: str
    parent_id: Optional[uuid.UUID] = None
    is_active: bool
    size_guide: Optional[dict] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class CategoryTreeNode(BaseModel):
    id: uuid.UUID
    name: str
    parent_id: Optional[uuid.UUID] = None
    # Indique si la catégorie a son propre guide des tailles (admin)
    size_guide: Optional[dict] = None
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


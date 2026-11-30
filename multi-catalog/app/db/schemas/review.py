import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, Field, field_validator


class ReviewUpsert(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = Field(default=None, max_length=2000)
    author_name: str = Field(min_length=1, max_length=60)

    @field_validator("comment", "author_name", mode="before")
    @classmethod
    def strip(cls, v):
        if isinstance(v, str):
            v = v.strip()
            return v or None
        return v


class ReviewRead(BaseModel):
    id: uuid.UUID
    author_name: str
    rating: int
    comment: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ReviewListResponse(BaseModel):
    data: list[ReviewRead]
    total: int
    page: int
    limit: int
    rating_avg: Decimal
    review_count: int
    # Nombre d'avis par note : {"5": 12, "4": 3, ...}
    distribution: dict[str, int]


class MyReviewResponse(BaseModel):
    """Peut-on noter ce produit, et l'avis existant éventuel."""
    can_review: bool
    review: Optional[ReviewRead] = None


class ReviewVisibilityUpdate(BaseModel):
    is_hidden: bool

"""Avis clients : validation des entrées et refus des non-acheteurs."""
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.db.schemas.review import ReviewUpsert
from app.services.review_service import ReviewService


def test_comment_and_name_are_trimmed_and_blank_comment_dropped():
    r = ReviewUpsert(rating=5, comment="   ", author_name="  Amara D. ")
    assert r.comment is None and r.author_name == "Amara D."


@pytest.mark.parametrize("rating", [0, 6])
def test_rating_must_be_between_1_and_5(rating):
    with pytest.raises(ValidationError):
        ReviewUpsert(rating=rating, author_name="A")


def test_blank_author_rejected():
    with pytest.raises(ValidationError):
        ReviewUpsert(rating=4, author_name="   ")


@pytest.mark.asyncio
async def test_upsert_refused_without_delivered_purchase():
    svc = ReviewService.__new__(ReviewService)
    svc._product = AsyncMock(return_value=SimpleNamespace())
    svc.repo = SimpleNamespace(upsert=AsyncMock())
    with patch("app.services.review_service.has_delivered_purchase", AsyncMock(return_value=False)):
        with pytest.raises(HTTPException) as exc:
            await svc.upsert(uuid.uuid4(), uuid.uuid4(), ReviewUpsert(rating=5, author_name="A"))
    assert exc.value.status_code == 403
    svc.repo.upsert.assert_not_called()

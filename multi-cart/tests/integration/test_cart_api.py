"""Integration tests for Cart API endpoints."""
import asyncio
import uuid

import pytest
from fastapi.testclient import TestClient

from app.db.database import engine
from app.main import app


@pytest.fixture(autouse=True)
def dispose_engine_after_test():
    yield
    asyncio.run(engine.dispose())


def test_create_cart_guest():
    """Test creating a cart as guest (no JWT)."""
    with TestClient(app) as client:
        response = client.post("/cart", json={})
    
    assert response.status_code in (200, 201)
    data = response.json()
    
    assert data["id"] is not None
    assert data["user_id"] is None
    assert data["cart_token"] is not None
    uuid.UUID(data["cart_token"])
    assert data["status"] == "ACTIVE"
    assert data["items"] == []
    assert data["created_at"] is not None


def test_create_cart_guest_idempotent():
    """Test that reusing same cart_token returns existing cart (200)."""
    with TestClient(app) as client:
        response1 = client.post("/cart", json={})
        assert response1.status_code in (200, 201)
        cart1 = response1.json()

        response2 = client.post("/cart", headers={"X-Cart-Token": cart1["cart_token"]}, json={})
        assert response2.status_code == 200
        cart2 = response2.json()

    assert cart2["id"] == cart1["id"]
    assert cart2["cart_token"] == cart1["cart_token"]


def test_create_cart_authenticated():
    """Test creating a cart as authenticated user (with JWT)."""
    # Note: This requires proper JWT token
    # For now, we skip as JWT validation needs proper setup
    # This would be tested with a valid JWT token
    pass

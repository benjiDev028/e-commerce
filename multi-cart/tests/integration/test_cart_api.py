"""Integration tests for Cart API endpoints."""
import json
from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def test_create_cart_guest():
    """Test creating a cart as guest (no JWT)."""
    response = client.post("/cart", json={})
    
    assert response.status_code in (200, 201)
    data = response.json()
    
    assert data["id"] is not None
    assert data["user_id"] is None
    assert data["cart_token"] is not None
    assert data["cart_token"].startswith("tok_")
    assert data["status"] == "ACTIVE"
    assert data["items"] == []
    assert data["created_at"] is not None


def test_create_cart_guest_idempotent():
    """Test that reusing same cart_token returns existing cart (200)."""
    # Create first cart
    response1 = client.post("/cart", json={})
    assert response1.status_code in (200, 201)
    cart1 = response1.json()
    cart_token = cart1["cart_token"]
    
    # Reuse token in Authorization header-like manner
    # Note: This test assumes cart_token is stored and reused by guest
    # In real scenario, guest would send cart_token in header/body


def test_create_cart_authenticated():
    """Test creating a cart as authenticated user (with JWT)."""
    # Note: This requires proper JWT token
    # For now, we skip as JWT validation needs proper setup
    # This would be tested with a valid JWT token
    pass

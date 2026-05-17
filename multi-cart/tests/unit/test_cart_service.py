"""Unit tests for CartService."""
import uuid
from unittest.mock import Mock

from app.db.models.cart import Cart
from app.services.cart_service import CartService


def test_get_or_create_cart_authenticated_new():
    """Test creating new cart for authenticated user."""
    mock_db = Mock()
    mock_repo = Mock()
    
    service = CartService(mock_db)
    service.repository = mock_repo
    
    # Repository returns None (no existing cart)
    mock_repo.get_active_by_user.return_value = None
    
    # Create new cart
    new_cart = Cart(
        id=str(uuid.uuid4()),
        user_id="user-123",
        cart_token=None,
        status="ACTIVE",
    )
    mock_repo.create.return_value = new_cart
    
    user_id = "user-123"
    cart, created = service.get_or_create_cart(user_id=user_id)
    
    assert created is True
    assert cart.id == new_cart.id
    mock_repo.get_active_by_user.assert_called_once_with(user_id)
    mock_repo.create.assert_called_once()


def test_get_or_create_cart_authenticated_existing():
    """Test returning existing cart for authenticated user."""
    mock_db = Mock()
    mock_repo = Mock()
    
    service = CartService(mock_db)
    service.repository = mock_repo
    
    # Repository returns existing cart
    existing_cart = Cart(
        id=str(uuid.uuid4()),
        user_id="user-123",
        cart_token=None,
        status="ACTIVE",
    )
    mock_repo.get_active_by_user.return_value = existing_cart
    
    user_id = "user-123"
    cart, created = service.get_or_create_cart(user_id=user_id)
    
    assert created is False
    assert cart.id == existing_cart.id
    mock_repo.get_active_by_user.assert_called_once_with(user_id)
    mock_repo.create.assert_not_called()


def test_get_or_create_cart_guest_new():
    """Test creating new cart for guest user."""
    mock_db = Mock()
    mock_repo = Mock()
    
    service = CartService(mock_db)
    service.repository = mock_repo
    
    # Repository returns None (no existing cart)
    mock_repo.get_active_by_token.return_value = None
    
    # Create new cart
    new_cart = Cart(
        id=str(uuid.uuid4()),
        user_id=None,
        cart_token="tok_abc123",
        status="ACTIVE",
    )
    mock_repo.create.return_value = new_cart
    
    cart_token = "tok_abc123"
    cart, created = service.get_or_create_cart(cart_token=cart_token)
    
    assert created is True
    assert cart.cart_token == "tok_abc123"
    mock_repo.get_active_by_token.assert_called_once_with(cart_token)
    mock_repo.create.assert_called_once()


def test_get_or_create_cart_guest_existing():
    """Test returning existing cart for guest user."""
    mock_db = Mock()
    mock_repo = Mock()
    
    service = CartService(mock_db)
    service.repository = mock_repo
    
    # Repository returns existing cart
    existing_cart = Cart(
        id=str(uuid.uuid4()),
        user_id=None,
        cart_token="tok_abc123",
        status="ACTIVE",
    )
    mock_repo.get_active_by_token.return_value = existing_cart
    
    cart_token = "tok_abc123"
    cart, created = service.get_or_create_cart(cart_token=cart_token)
    
    assert created is False
    assert cart.cart_token == "tok_abc123"
    mock_repo.get_active_by_token.assert_called_once_with(cart_token)
    mock_repo.create.assert_not_called()

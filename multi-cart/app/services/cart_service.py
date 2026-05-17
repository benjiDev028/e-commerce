import uuid
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.cart import Cart
from app.repositories.cart_repository import CartRepository
from app.core.logging import logger


class CartService:
    def __init__(self, db: AsyncSession):
        self.repository = CartRepository(db)

    async def get_active_guest_cart(self, cart_token: str) -> Cart | None:
        """Get an active guest cart by token without creating a new cart."""
        return await self.repository.get_active_by_token(cart_token)

    async def get_or_create_cart(
        self, user_id: UUID | None = None, cart_token: str | None = None
    ) -> tuple[Cart, bool]:
        """
        Get existing ACTIVE cart or create a new one.
        
        Args:
            user_id: UUID of authenticated user (None for guests)
            cart_token: Token for guest carts (None for authenticated users)
        
        Returns:
            Tuple of (Cart, created: bool)
            - created=False if cart already existed
            - created=True if new cart was created
        """
        if user_id:
            existing = await self.repository.get_active_by_user(str(user_id))
            logger.info(f"Looking for existing cart for user: {user_id}")
        elif cart_token:
            existing = await self.repository.get_active_by_token(cart_token)
            logger.info(f"Looking for existing cart with token: {cart_token}")
        else:
            existing = None

        if existing:
            logger.info(f"Found existing cart: {existing.id}")
            return existing, False

        # Create new cart
        new_cart = Cart(
            user_id=str(user_id) if user_id else None,
            cart_token=cart_token,
            status="ACTIVE",
        )
        created_cart = await self.repository.create(new_cart)
        logger.info(f"Created new cart: {created_cart.id}")
        return created_cart, True

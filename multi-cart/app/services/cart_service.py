import uuid
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.catalog_client import CatalogClient
from app.db.models.cart import Cart
from app.db.models.cart_item import CartItem
from app.repositories.cart_repository import CartRepository
from app.repositories.cart_item_repository import CartItemRepository
from app.core.logging import logger


class CartService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = CartRepository(db)
        self.item_repository = CartItemRepository(db)
        self.catalog_client = CatalogClient()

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

    async def resolve_active_cart(
        self,
        user_id: UUID | None = None,
        cart_token: str | None = None,
    ) -> Cart:
        if user_id:
            cart = await self.repository.get_active_by_user(str(user_id))
        elif cart_token:
            cart = await self.repository.get_active_by_token(cart_token)
        else:
            cart = None

        if not cart:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Active cart not found",
            )

        return cart

    async def add_item(
        self,
        *,
        user_id: UUID | None,
        cart_token: str | None,
        product_id: UUID,
        qty: int,
    ) -> CartItem:
        cart = await self.resolve_active_cart(user_id=user_id, cart_token=cart_token)
        product = await self.catalog_client.get_active_product(product_id)

        existing_item = await self.item_repository.get_by_cart_and_product(
            str(cart.id),
            str(product_id),
        )
        target_qty = qty + (existing_item.qty if existing_item else 0)

        if product.stock < target_qty:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Insufficient stock",
            )

        if existing_item:
            logger.info(
                f"Incrementing cart item item_id={existing_item.id} qty={existing_item.qty}->{target_qty}"
            )
            return await self.item_repository.update_quantity(existing_item, target_qty)

        cart_item = CartItem(
            cart_id=str(cart.id),
            tenant_id=product.tenant_id,
            product_id=str(product.id),
            qty=qty,
            unit_price_snapshot=Decimal(product.price),
            title_snapshot=product.title,
            currency=product.currency,
        )
        created = await self.item_repository.create(cart_item)
        logger.info(f"Created cart item id={created.id} cart_id={cart.id}")
        return created

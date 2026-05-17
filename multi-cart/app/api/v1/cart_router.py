import uuid

from fastapi import APIRouter, Depends, Header, Response, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.core.dependencies.auth import get_optional_current_user
from app.db.database import get_db
from app.db.schemas.cart import CartRead
from app.services.cart_service import CartService
from app.core.logging import logger

router = APIRouter(prefix="/cart", tags=["cart"])


@router.post("", response_model=CartRead)
async def create_or_get_cart(
    response: Response,
    x_cart_token: str | None = Header(default=None, alias="X-Cart-Token"),
    current_user: UUID | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartRead:
    """
    GET or CREATE a cart for authenticated or guest users.
    
    - If JWT is present: return cart linked to user_id (200 or 201)
    - If no JWT and X-Cart-Token is present: return guest cart linked to token (200)
    - If no JWT and no known cart token: generate cart_token and return cart (201)
    
    Returns 201 (Created) if new cart was created, 200 (OK) if existing.
    """
    user_id = current_user
    cart_token = None
    service = CartService(db)

    if not user_id:
        incoming_cart_token = x_cart_token.strip() if x_cart_token else None

        if incoming_cart_token:
            existing_cart = await service.get_active_guest_cart(incoming_cart_token)
            if existing_cart:
                logger.info(f"Found guest cart by token: {existing_cart.id}")
                response.status_code = status.HTTP_200_OK
                return existing_cart

            logger.info("Guest cart token not found, creating a new guest cart")

        cart_token = str(uuid.uuid4())
        logger.info(f"Guest cart token generated: {cart_token}")
    else:
        logger.info(f"Authenticated user: {user_id}")

    cart, created = await service.get_or_create_cart(user_id=user_id, cart_token=cart_token)

    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK

    return cart

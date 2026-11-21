import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID

from app.core import fee_rates
from app.services.pricing import client_unit_price
from app.core.dependencies.auth import get_optional_current_user
from app.core.rate_limit import RateLimit
from app.db.database import get_db
from app.db.models.cart_item import CartItem
from app.db.schemas.cart import (
    CartActiveRead,
    CartCheckoutRequest,
    CartCheckoutResponse,
    CartMergeRequest,
    CartMergeResponse,
    CartRead,
)
from app.db.schemas.cart_item import (
    CartItemAddResponse,
    CartItemCreate,
    CartItemQuantityUpdate,
)
from app.services.cart_service import CartService
from app.core.logging import logger

router = APIRouter(prefix="/cart", tags=["cart"])


@router.get("", response_model=CartActiveRead)
async def get_active_cart(
    x_cart_token: str | None = Header(default=None, alias="X-Cart-Token"),
    current_user: UUID | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartActiveRead:
    """
    Read the active cart with items grouped by tenant.

    The cart is resolved from the authenticated user_id or from X-Cart-Token.
    When the user is authenticated but no user-linked cart exists (e.g. merge
    failed on login), the service falls back to the guest cart via cart_token.
    Tenant names are fetched from Tenant-service.
    """
    cart_token = x_cart_token.strip() if x_cart_token else None
    service = CartService(db)
    return await service.get_active_cart_details(
        user_id=current_user,
        cart_token=cart_token,
    )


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

        cart_token = secrets.token_urlsafe(32)
        logger.info(f"Guest cart token generated: {cart_token[:8]}…")
    else:
        logger.info(f"Authenticated user: {str(user_id)[:8]}…")

    cart, created = await service.get_or_create_cart(user_id=user_id, cart_token=cart_token)

    response.status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK

    return cart


@router.post("/merge", response_model=CartMergeResponse)
async def merge_guest_cart(
    data: CartMergeRequest,
    current_user: UUID | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartMergeResponse:
    """
    Merge a guest cart into the authenticated user's active cart.

    The Authorization Bearer token is required because the target cart belongs
    to the newly logged-in user.
    """
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connectez-vous pour continuer.",
        )

    service = CartService(db)
    return await service.merge_guest_cart(
        user_id=current_user,
        cart_token=data.cart_token,
    )


@router.post(
    "/checkout",
    response_model=CartCheckoutResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(RateLimit(10, 60))],   # anti-spam : commandes en rafale
)
async def checkout_cart(
    data: CartCheckoutRequest,
    x_cart_token: str | None = Header(default=None, alias="X-Cart-Token"),
    current_user: UUID | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartCheckoutResponse:
    """
    Checkout a cart. Requires either a JWT (authenticated user) or an
    X-Cart-Token (guest). Orders are created per tenant through Order-service
    and rolled back if one creation fails.

    For authenticated users, cart_token is passed as a fallback: if the user has
    no active user-linked cart (e.g. merge failed on login), the service falls
    back to the guest cart identified by cart_token.
    """
    cart_token = x_cart_token.strip() if x_cart_token else None
    if current_user is None and not cart_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre panier a expiré. Rechargez la page pour en créer un nouveau.",
        )

    service = CartService(db)
    return await service.checkout(
        user_id=current_user,
        cart_token=cart_token,
        checkout_data=data,
    )


@router.post("/items", response_model=CartItemAddResponse, status_code=status.HTTP_201_CREATED)
async def add_cart_item(
    data: CartItemCreate,
    x_cart_token: str | None = Header(default=None, alias="X-Cart-Token"),
    current_user: UUID | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartItemAddResponse:
    """
    Add a product to the active cart.

    The cart is resolved from the authenticated user_id or from X-Cart-Token.
    Product tenant, title, price and currency are always fetched from Catalog.
    """
    cart_token = x_cart_token.strip() if x_cart_token else None
    service = CartService(db)
    item = await service.add_item(
        user_id=current_user,
        cart_token=cart_token,
        product_id=data.product_id,
        qty=data.qty,
        selected_attributes=data.selected_attributes,
        variant_id=data.variant_id,
    )
    return _cart_item_response(item)


@router.delete(
    "/items/{item_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_cart_item(
    item_id: UUID,
    x_cart_token: str | None = Header(default=None, alias="X-Cart-Token"),
    current_user: UUID | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """
    Explicitly remove an item from the active cart.

    Ownership is checked through the active cart before deletion.
    """
    cart_token = x_cart_token.strip() if x_cart_token else None
    service = CartService(db)
    await service.remove_item(
        user_id=current_user,
        cart_token=cart_token,
        item_id=item_id,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch(
    "/items/{item_id}",
    response_model=CartItemAddResponse,
    responses={status.HTTP_204_NO_CONTENT: {"description": "Item deleted"}},
)
async def update_cart_item_quantity(
    item_id: UUID,
    data: CartItemQuantityUpdate,
    x_cart_token: str | None = Header(default=None, alias="X-Cart-Token"),
    current_user: UUID | None = Depends(get_optional_current_user),
    db: AsyncSession = Depends(get_db),
) -> CartItemAddResponse | Response:
    """
    Update an existing item quantity.

    qty=0 deletes the item. Ownership is checked through the active cart.
    Stock is checked through Catalog-service only when quantity increases.
    """
    cart_token = x_cart_token.strip() if x_cart_token else None
    service = CartService(db)
    item = await service.update_item_quantity(
        user_id=current_user,
        cart_token=cart_token,
        item_id=item_id,
        qty=data.qty,
    )

    if item is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return _cart_item_response(item)


def _cart_item_response(item: CartItem) -> CartItemAddResponse:
    unit_price = float(item.unit_price_snapshot)
    subtotal = round(unit_price * item.qty, 2)
    rates = fee_rates.current()
    client_unit = client_unit_price(item.unit_price_snapshot, rates.maishapay_pct, rates.zariha_pct)
    return CartItemAddResponse(
        id=item.id,
        cart_id=item.cart_id,
        product_id=item.product_id,
        variant_id=item.variant_id,
        selected_attributes=item.selected_attributes,
        tenant_id=item.tenant_id,
        title_snapshot=item.title_snapshot,
        unit_price_snapshot=unit_price,
        currency=item.currency,
        qty=item.qty,
        subtotal=subtotal,
        client_unit_price=float(client_unit),
        client_subtotal=float(client_unit * item.qty),
    )

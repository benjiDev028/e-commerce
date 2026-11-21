import asyncio
import hashlib
import json
import uuid
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import fee_rates
from app.core.catalog_client import CatalogClient
from app.core.order_client import OrderClient
from app.core.tenant_client import TenantClient
from app.db.models.cart import Cart
from app.db.models.cart_item import CartItem
from app.db.schemas.cart import (
    CartFeesRead,
    CartActiveRead,
    CartCheckoutOrderRead,
    CartCheckoutRequest,
    CartCheckoutResponse,
    CartMergeResponse,
    CartTenantGroupRead,
    CartTenantItemRead,
)
from app.enums.cart_status import CartStatus
from app.services.pricing import client_unit_price, order_breakdown
from app.repositories.cart_repository import CartRepository
from app.repositories.cart_item_repository import CartItemRepository
from app.core.logging import logger

# Devise unique des commandes (décision du 2026-11-14)
CHECKOUT_CURRENCY = "USD"
UNAVAILABLE_TENANT_NAME = "Boutique indisponible"


def split_checkout_items(items: list, tenant_id: int | None) -> tuple[list, list]:
    """(articles à commander, articles qui restent dans le panier)."""
    if tenant_id is None:
        return list(items), []
    return ([i for i in items if i.tenant_id == tenant_id],
            [i for i in items if i.tenant_id != tenant_id])


def checkout_idempotency_key(cart_id, tenant_id: int, items: list) -> str:
    """Même panier + même boutique + mêmes articles → même clé (double clic,
    nouvel essai réseau). Le panier restant actif, une 2e commande de la même
    boutique plus tard (autres articles) doit avoir une autre clé."""
    digest = hashlib.sha256(
        ",".join(sorted(f"{i.id}:{i.qty}" for i in items)).encode()
    ).hexdigest()[:16]
    return f"{cart_id}-{tenant_id}-{digest}"


class CartService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = CartRepository(db)
        self.item_repository = CartItemRepository(db)
        self.catalog_client = CatalogClient()
        self.tenant_client = TenantClient()
        self.order_client = OrderClient()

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
            logger.info(f"Looking for existing cart for user: {str(user_id)[:8]}…")
        elif cart_token:
            existing = await self.repository.get_active_by_token(cart_token)
            logger.info(f"Looking for existing cart with token: {cart_token[:8]}…")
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
        lock: bool = False,
    ) -> Cart:
        cart: Cart | None = None

        if user_id:
            cart = await self.repository.get_active_by_user(str(user_id), lock=lock)
            if not cart and cart_token:
                # Fallback : l'utilisateur est authentifié mais aucun panier lié à
                # son user_id n'existe — cela arrive quand la fusion du panier guest
                # a échoué silencieusement lors de la connexion.
                # On n'accepte que les paniers sans propriétaire (user_id IS NULL)
                # pour éviter qu'un utilisateur accède au panier d'un autre.
                guest = await self.repository.get_active_by_token(cart_token, lock=lock)
                if guest and guest.user_id is None:
                    logger.info(
                        f"resolve_active_cart: fallback to guest cart id={guest.id} "
                        f"for user {str(user_id)[:8]}… (merge must have failed on login)"
                    )
                    cart = guest
        elif cart_token:
            cart = await self.repository.get_active_by_token(cart_token, lock=lock)

        if not cart:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Votre panier est introuvable. Rechargez la page.",
            )

        return cart

    async def add_item(
        self,
        *,
        user_id: UUID | None,
        cart_token: str | None,
        product_id: UUID,
        qty: int,
        selected_attributes: dict[str, str] | None = None,
        variant_id: UUID | None = None,
    ) -> CartItem:
        cart = await self.resolve_active_cart(user_id=user_id, cart_token=cart_token, lock=True)
        product = await self.catalog_client.get_active_product(product_id)
        selection = _normalize_selected_attributes(selected_attributes)
        variant = _resolve_variant(product, selection, variant_id)
        if variant and not selection:
            selection = _normalize_selected_attributes(variant.attrs)
        option_signature = _option_signature(selection)
        stock = variant.stock if variant else product.stock
        unit_price = Decimal(variant.price) if variant and variant.price is not None else Decimal(product.price)
        title_snapshot = _variant_title(product.title, selection, product.attributes)

        existing_item = await self.item_repository.get_by_cart_and_product(
            str(cart.id),
            str(product_id),
            option_signature,
        )
        target_qty = qty + (existing_item.qty if existing_item else 0)

        if stock < target_qty:
            if stock == 0:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Stock épuisé : {product.title}",
                )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Stock insuffisant : il reste {stock} exemplaire(s) de « {product.title} »",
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
            variant_id=str(variant.id) if variant else (str(variant_id) if variant_id else None),
            selected_attributes=selection or None,
            option_signature=option_signature,
            qty=qty,
            unit_price_snapshot=unit_price,
            title_snapshot=title_snapshot,
            image_snapshot=_variant_image(product, selection),
            currency=product.currency,
        )
        created = await self.item_repository.create(cart_item)
        logger.info(f"Created cart item id={created.id} cart_id={cart.id}")
        return created

    async def get_active_cart_details(
        self,
        *,
        user_id: UUID | None,
        cart_token: str | None,
    ) -> CartActiveRead:
        cart = await self.resolve_active_cart(user_id=user_id, cart_token=cart_token)
        items = await self.item_repository.list_by_cart(str(cart.id), limit=100)

        grouped_items: dict[int, list[CartItem]] = {}
        for item in items:
            grouped_items.setdefault(item.tenant_id, []).append(item)

        tenant_groups: list[CartTenantGroupRead] = []
        total = Decimal("0.00")
        service_fee = Decimal("0.00")
        rates = fee_rates.current()
        currency = items[0].currency if items else "USD"

        # Fetch stock for all unique product_ids in parallel (best-effort)
        unique_pids = list({item.product_id for tenant_items in grouped_items.values() for item in tenant_items})

        async def _safe_get_product(pid: str):
            try:
                return await self.catalog_client.get_active_product(UUID(pid))
            except Exception:
                return None

        fetched = await asyncio.gather(*[_safe_get_product(pid) for pid in unique_pids])
        product_map = {pid: p for pid, p in zip(unique_pids, fetched)}

        for tenant_id, tenant_items in grouped_items.items():
            # Boutique fermée/suspendue depuis l'ajout : le panier reste lisible,
            # ses articles passent en rupture (le client peut les retirer).
            tenant_closed = False
            try:
                tenant = await self.tenant_client.get_public_tenant(tenant_id)
                tenant_name = tenant.name
            except HTTPException as exc:
                if exc.status_code != status.HTTP_404_NOT_FOUND:
                    raise
                tenant_closed = True
                tenant_name = UNAVAILABLE_TENANT_NAME
                logger.info(f"Cart {cart.id}: tenant {tenant_id} unavailable, items shown out of stock")
            response_items: list[CartTenantItemRead] = []
            tenant_subtotal = Decimal("0.00")
            breakdown = order_breakdown(
                [(item.unit_price_snapshot, item.qty) for item in tenant_items],
                rates.maishapay_pct, rates.zariha_pct,
            )

            for item in tenant_items:
                item_subtotal = Decimal(item.unit_price_snapshot) * item.qty
                tenant_subtotal += item_subtotal
                client_unit = client_unit_price(item.unit_price_snapshot, rates.maishapay_pct, rates.zariha_pct)
                product = product_map.get(item.product_id)
                try:
                    if tenant_closed:
                        stock = 0
                    else:
                        stock = _stock_for_item(product, item) if product is not None else None
                except HTTPException:
                    # Variant deleted/changed since item was added — treat as out of stock
                    stock = 0
                response_items.append(
                    CartTenantItemRead(
                        id=item.id,
                        product_id=item.product_id,
                        variant_id=item.variant_id,
                        selected_attributes=item.selected_attributes,
                        title_snapshot=item.title_snapshot,
                        image_snapshot=item.image_snapshot,
                        unit_price_snapshot=_money_to_float(item.unit_price_snapshot),
                        qty=item.qty,
                        subtotal=_money_to_float(item_subtotal),
                        client_unit_price=_money_to_float(client_unit),
                        client_subtotal=_money_to_float(client_unit * item.qty),
                        stock=stock,
                    )
                )

            total += breakdown.total
            service_fee += breakdown.service_fee
            tenant_groups.append(
                CartTenantGroupRead(
                    tenant_id=tenant_id,
                    tenant_name=tenant_name,
                    subtotal=_money_to_float(tenant_subtotal),
                    total=_money_to_float(breakdown.total),
                    service_fee=_money_to_float(breakdown.service_fee),
                    items=response_items,
                )
            )

        return CartActiveRead(
            id=cart.id,
            status=cart.status,
            total=_money_to_float(total),
            service_fee=_money_to_float(service_fee),
            currency=currency,
            fees=CartFeesRead(maishapay_pct=float(rates.maishapay_pct), zariha_pct=float(rates.zariha_pct)),
            tenants=tenant_groups,
        )

    async def update_item_quantity(
        self,
        *,
        user_id: UUID | None,
        cart_token: str | None,
        item_id: UUID,
        qty: int,
    ) -> CartItem | None:
        cart = await self.resolve_active_cart(user_id=user_id, cart_token=cart_token)
        item = await self.item_repository.get_by_id_and_cart(str(item_id), str(cart.id))

        if not item:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Cet article n'est plus dans votre panier.",
            )

        if qty == 0:
            logger.info(f"Deleting cart item id={item.id} cart_id={cart.id}")
            await self.item_repository.delete(item)
            return None

        if qty > item.qty:
            product = await self.catalog_client.get_active_product(UUID(item.product_id))
            stock = _stock_for_item(product, item)
            if stock < qty:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Stock insuffisant : il reste {stock} exemplaire(s) de « {product.title} »",
                )

        logger.info(f"Updating cart item id={item.id} qty={item.qty}->{qty}")
        return await self.item_repository.update_quantity(item, qty)

    async def remove_item(
        self,
        *,
        user_id: UUID | None,
        cart_token: str | None,
        item_id: UUID,
    ) -> None:
        cart = await self.resolve_active_cart(user_id=user_id, cart_token=cart_token)
        item = await self.item_repository.get_by_id_and_cart(str(item_id), str(cart.id))

        if not item:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Cet article n'est plus dans votre panier.",
            )

        logger.info(f"Removing cart item id={item.id} cart_id={cart.id}")
        await self.item_repository.delete(item)

    async def merge_guest_cart(
        self,
        *,
        user_id: UUID,
        cart_token: str,
    ) -> CartMergeResponse:
        guest_cart = await self.repository.get_active_by_token(cart_token)
        if not guest_cart:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Votre panier a expiré. Rechargez la page pour en créer un nouveau.",
            )

        # get_or_create_cart commits its own transaction (user cart creation) — intentional.
        user_cart, _ = await self.get_or_create_cart(user_id=user_id, cart_token=None)
        guest_items = await self.item_repository.list_by_cart(str(guest_cart.id))
        items_merged = 0
        items_skipped = 0
        skipped_titles: list[str] = []
        merged_total = Decimal("0.00")

        # Stage all item changes without committing so the whole merge is atomic.
        for guest_item in guest_items:
            try:
                product = await self.catalog_client.get_active_product(UUID(guest_item.product_id))
                stock = _stock_for_item(product, guest_item)
            except HTTPException:
                # Product deleted or variant changed — skip this item
                logger.info(
                    f"Merge skipping item id={guest_item.id} product_id={guest_item.product_id}: "
                    "product/variant unavailable"
                )
                skipped_titles.append(guest_item.title_snapshot)
                items_skipped += 1
                continue
            existing_item = await self.item_repository.get_by_cart_and_product(
                str(user_cart.id),
                guest_item.product_id,
                guest_item.option_signature or "",
            )
            target_qty = guest_item.qty + (existing_item.qty if existing_item else 0)

            if stock < target_qty:
                logger.info(
                    f"Skipping merge item id={guest_item.id} product_id={guest_item.product_id} "
                    f"target_qty={target_qty} stock={stock}"
                )
                skipped_titles.append(guest_item.title_snapshot)
                items_skipped += 1
                continue

            if existing_item:
                self.item_repository.stage_update_quantity(existing_item, target_qty)
                merged_total += _client(existing_item.unit_price_snapshot) * target_qty
            else:
                self.item_repository.stage_create(
                    CartItem(
                        cart_id=str(user_cart.id),
                        tenant_id=guest_item.tenant_id,
                        product_id=guest_item.product_id,
                        variant_id=guest_item.variant_id,
                        selected_attributes=guest_item.selected_attributes,
                        option_signature=guest_item.option_signature or "",
                        qty=guest_item.qty,
                        unit_price_snapshot=guest_item.unit_price_snapshot,
                        title_snapshot=guest_item.title_snapshot,
                        image_snapshot=guest_item.image_snapshot,
                        currency=guest_item.currency,
                    )
                )
                merged_total += _client(guest_item.unit_price_snapshot) * guest_item.qty
            items_merged += 1

        # Stage guest cart status change.
        guest_cart.status = CartStatus.MERGED.value

        # Single atomic commit — all or nothing.
        try:
            await self.db.commit()
        except Exception as exc:
            await self.db.rollback()
            logger.error(f"Merge failed for cart_token={cart_token[:8]}…: {exc}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Votre panier n'a pas pu être fusionné avec celui de votre compte. Réessayez.",
            ) from exc

        return CartMergeResponse(
            id=user_cart.id,
            status=user_cart.status,
            items_merged=items_merged,
            items_skipped=items_skipped,
            skipped_titles=skipped_titles,
            total=_money_to_float(merged_total),
        )

    async def checkout(
        self,
        *,
        user_id: UUID | None = None,
        cart_token: str | None = None,
        checkout_data: CartCheckoutRequest,
    ) -> CartCheckoutResponse:
        cart = await self.resolve_active_cart(user_id=user_id, cart_token=cart_token, lock=True)
        cart_items = await self.item_repository.list_by_cart(str(cart.id))
        items, remaining = split_checkout_items(cart_items, checkout_data.tenant_id)

        if not items:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Votre panier est vide." if not cart_items
                else "Cette boutique n'a plus d'articles dans votre panier.",
            )

        grouped_items: dict[int, list[CartItem]] = {}
        for item in items:
            grouped_items.setdefault(item.tenant_id, []).append(item)

        created_orders: list[CartCheckoutOrderRead] = []
        created_order_ids: list[UUID] = []
        total = Decimal("0.00")

        # Étape 1 : pré-valider le stock en parallèle — message lisible avant decrement.
        async def _fetch(item):
            return await self.catalog_client.get_active_product(UUID(item.product_id)), item

        product_item_pairs = await asyncio.gather(*[_fetch(item) for item in items])
        for product, item in product_item_pairs:
            # Tout est en dollars : additionner USD et CDF donnait un total faux.
            currency = str(getattr(product, "currency", None) or item.currency or "").upper()
            if currency != CHECKOUT_CURRENCY or str(item.currency or "").upper() != CHECKOUT_CURRENCY:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"« {product.title} » n'est plus vendu (prix en {currency or 'devise inconnue'}, "
                           "les achats se font en dollars). Retirez-le du panier pour continuer.",
                )
            stock = _stock_for_item(product, item)
            if stock < item.qty:
                if stock == 0:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"« {product.title} » est en rupture de stock. Retirez-le du panier pour continuer.",
                    )
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Stock insuffisant pour « {product.title} » — il reste {stock} exemplaire(s) mais vous en avez {item.qty} dans votre panier.",
                )

        # Frais client : taux relus (≤ 10 s) et total recalculé côté serveur, boutique
        # par boutique (une commande = une boutique). Le front envoie le total qu'il a
        # affiché : s'il diffère, on refuse plutôt que de faire payer un autre montant.
        rates = await fee_rates.fresh()
        breakdowns = {
            tenant_id: order_breakdown(
                [(item.unit_price_snapshot, item.qty) for item in tenant_items],
                rates.maishapay_pct, rates.zariha_pct,
            )
            for tenant_id, tenant_items in grouped_items.items()
        }
        expected_total = sum((b.total for b in breakdowns.values()), Decimal("0.00"))
        if checkout_data.expected_total is not None and Decimal(checkout_data.expected_total) != expected_total:
            logger.info(
                f"Checkout cart={cart.id} : total affiché {checkout_data.expected_total} ≠ recalculé {expected_total}"
            )
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    f"Le prix a changé : le nouveau total est de {expected_total:.2f} {CHECKOUT_CURRENCY} "
                    "(frais de service inclus). Vérifiez votre panier avant de confirmer."
                ),
            )

        # Étape 2 : décrémenter le stock atomiquement.
        all_items = [
            {"product_id": item.product_id, "qty": item.qty, "variant_id": item.variant_id}
            for item in items
        ]
        await self.catalog_client.decrement_stock_batch(all_items)

        # Étape 2 : créer les commandes. Si échec → restaurer le stock.
        try:
            for tenant_id, tenant_items in grouped_items.items():
                tenant = await self.tenant_client.get_public_tenant(tenant_id)
                fees = breakdowns[tenant_id]
                # subtotal / prix unitaires = prix CLIENT (ce que le client a vu et paie) ;
                # le prix vendeur et le détail des frais sont figés à côté.
                subtotal = fees.total
                payload = {
                    "cart_id": cart.id,
                    "user_id": user_id,
                    "customer_snapshot": checkout_data.customer_snapshot,
                    "tenant_id": tenant_id,
                    "tenant_name": tenant.name,
                    "delivery_method": checkout_data.delivery_method.value,
                    "address_id": checkout_data.address_id,
                    "address_snapshot": checkout_data.address_snapshot,
                    "pickup_info": checkout_data.pickup_info,
                    "currency": tenant_items[0].currency,
                    "subtotal": subtotal,
                    "seller_subtotal": fees.seller_subtotal,
                    "service_fee_amount": fees.service_fee,
                    "maishapay_fee_amount": fees.maishapay_fee,
                    "zariha_fee_amount": fees.zariha_fee,
                    "maishapay_fee_pct": fees.maishapay_pct,
                    "zariha_fee_pct": fees.zariha_pct,
                    "fee_schedule_id": rates.schedule_id,
                    "payment_method": checkout_data.payment_method,
                    "payment_timing": checkout_data.payment_timing,
                    "payment_status": "UNPAID",
                    "items_snapshot": [
                        {
                            "cart_item_id": item.id,
                            "product_id": item.product_id,
                            "variant_id": item.variant_id,
                            "selected_attributes": item.selected_attributes,
                            "title_snapshot": item.title_snapshot,
                            "image_snapshot": item.image_snapshot,
                            "unit_price_snapshot": _client_at(item.unit_price_snapshot, rates),
                            "seller_unit_price": item.unit_price_snapshot,
                            "qty": item.qty,
                            "subtotal": _client_at(item.unit_price_snapshot, rates) * item.qty,
                        }
                        for item in tenant_items
                    ],
                }
                order = await self.order_client.create_order(
                    payload,
                    idempotency_key=checkout_idempotency_key(cart.id, tenant_id, tenant_items),
                )
                created_order_ids.append(order.order_id)
                created_orders.append(
                    CartCheckoutOrderRead(
                        order_id=order.order_id,
                        order_code=order.order_code,
                        tenant_id=tenant_id,
                        tenant_name=tenant.name,
                        subtotal=_money_to_float(subtotal),
                        service_fee=_money_to_float(fees.service_fee),
                        status=order.status,
                    )
                )
                total += subtotal
        except HTTPException as exc:
            await self.catalog_client.restore_stock_batch(all_items)
            await self._rollback_orders(created_order_ids)
            raise
        except Exception as exc:
            # Restaurer le stock si la création de commandes échoue
            await self.catalog_client.restore_stock_batch(all_items)
            await self._rollback_orders(created_order_ids)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="La commande n'a pas pu être passée. Rien n'a été débité : réessayez dans un instant.",
            ) from exc

        if remaining:
            # Commande d'une seule boutique : on retire ses articles, le panier
            # reste actif avec ceux des autres boutiques.
            for item in items:
                await self.db.delete(item)
            await self.db.commit()
        else:
            await self.repository.update_status(cart, CartStatus.CHECKED_OUT.value)

        return CartCheckoutResponse(
            cart_id=cart.id,
            orders=created_orders,
            total=_money_to_float(total),
        )

    async def _rollback_orders(self, order_ids: list[UUID]) -> None:
        for order_id in reversed(order_ids):
            await self.order_client.cancel_order(order_id)


def _client_at(seller_price, rates) -> Decimal:
    return client_unit_price(seller_price, rates.maishapay_pct, rates.zariha_pct)


def _client(seller_price) -> Decimal:
    """Prix affiché au client (frais inclus) aux taux en mémoire."""
    rates = fee_rates.current()
    return client_unit_price(seller_price, rates.maishapay_pct, rates.zariha_pct)


def _money_to_float(value: Decimal) -> float:
    return float(value.quantize(Decimal("0.01")))


def _normalize_selected_attributes(selected_attributes: dict[str, str] | None) -> dict[str, str]:
    if not selected_attributes:
        return {}
    return {
        str(key).strip(): str(value).strip()
        for key, value in selected_attributes.items()
        if str(key).strip() and str(value).strip()
    }


def _resolve_variant(product, selected_attributes: dict[str, str], variant_id: UUID | None):
    if not product.variants:
        return None

    if not selected_attributes:
        if variant_id is not None:
            for variant in product.variants:
                if str(variant.id) == str(variant_id):
                    return variant
        available_variants = [variant for variant in product.variants if variant.stock > 0]
        if len(available_variants) == 1:
            return available_variants[0]

    expected_names = [
        str(attribute.get("name")).strip()
        for attribute in (product.attributes or [])
        if attribute.get("name")
    ]
    missing = [name for name in expected_names if name not in selected_attributes]
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Choisissez : {', '.join(missing)}.",
        )

    for variant in product.variants:
        variant_attrs = {str(key): str(value) for key, value in (variant.attrs or {}).items()}
        attrs_match = all(variant_attrs.get(key) == value for key, value in selected_attributes.items())
        id_match = variant_id is None or str(variant.id) == str(variant_id)
        if attrs_match and id_match:
            return variant

    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Options du produit invalides : vérifiez votre sélection.",
    )


def _stock_for_item(product, item: Any) -> int:
    if not item.selected_attributes:
        return product.stock
    variant = _resolve_variant(product, item.selected_attributes, UUID(item.variant_id) if item.variant_id else None)
    return variant.stock if variant else product.stock


def _option_signature(selected_attributes: dict[str, str]) -> str:
    if not selected_attributes:
        return ""
    payload = json.dumps(selected_attributes, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _variant_title(base_title: str, selected_attributes: dict[str, str], attributes: list[dict]) -> str:
    values = _ordered_attribute_values(selected_attributes, attributes)
    if not values:
        return base_title
    title = f"{base_title} - {' / '.join(values)}"
    return title[:255]


def _ordered_attribute_values(selected_attributes: dict[str, str], attributes: list[dict]) -> list[str]:
    ordered_names = [
        str(attribute.get("name")).strip()
        for attribute in (attributes or [])
        if attribute.get("name")
    ]
    values: list[str] = []
    seen: set[str] = set()

    for name in ordered_names:
        value = selected_attributes.get(name)
        if value:
            values.append(value)
            seen.add(name)

    for name, value in selected_attributes.items():
        if name not in seen:
            values.append(value)

    return values


def _variant_image(product, selection: dict | None) -> str | None:
    """Photo de la variante choisie (ex. le sweater rose) : première photo dont
    l'option figure dans la sélection, sinon la photo principale."""
    chosen = {str(v) for v in (selection or {}).values() if v}
    for image in sorted(product.images or [], key=lambda i: i.get("sort_order", 0)):
        if image.get("option_value") and image["option_value"] in chosen:
            return image.get("url") or product.main_image
    return product.main_image


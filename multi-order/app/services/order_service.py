import secrets
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.catalog_client import restore_stock
from app.core.logging import get_logger
from app.core.notification_client import NotificationClient
from app.core.tenant_client import TenantClient
from app.core.user_client import UserClient
from app.db.models.order import Order
from app.db.models.order_event import OrderEvent
from app.db.models.order_item import OrderItem
from app.db.schemas.order import (
    AdminOrderListItem,
    AdminOrderListResponse,
    AdminOrderStatsCounts,
    AdminOrderStatsPeriod,
    AdminOrderStatsResponse,
    AdminOrderStatsRevenue,
    CustomerOrderListItem,
    CustomerOrderListResponse,
    OrderCancelDedicatedRequest,
    OrderCancelDedicatedResponse,
    OrderCancelRequest,
    OrderCreateRequest,
    OrderStatusUpdateEventRead,
    OrderStatusUpdateRequest,
    OrderStatusUpdateResponse,
    OrderTransitionRequest,
    TenantOrderListItem,
    TenantOrderListResponse,
    TenantOrderStatsResponse,
    money,
)
from app.enums.order_action import OrderAction
from app.enums.order_event_type import OrderEventType
from app.enums.order_status import OrderStatus
from app.enums.user_role import UserRole
from app.repositories.order_repository import OrderRepository
from app.services.order_state_machine import EVENT_BY_STATUS, is_valid_transition, next_status

logger = get_logger("order_service")


class OrderService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = OrderRepository(db)
        self.notifications = NotificationClient()
        self.tenants = TenantClient()
        self.users = UserClient()

    async def create_order(
        self,
        data: OrderCreateRequest,
        actor: dict[str, Any] | None = None,
        idempotency_key: str | None = None,
    ) -> Order:
        # Idempotency (F5) : si le checkout a déjà créé la commande pour cette
        # clé (retry après timeout réseau), on renvoie l'existante au lieu de
        # dupliquer une commande + un paiement.
        if idempotency_key:
            existing = await self.repository.get_by_idempotency(idempotency_key)
            if existing is not None:
                logger.info(
                    "create_order réutilise commande existante idempotency_key=%s order_id=%s",
                    idempotency_key, existing.id,
                )
                return existing

        self._check_forced_failure(data)
        self._validate_create_actor(data=data, actor=actor)

        order_code = secrets.token_hex(4).upper()
        order = Order(
            order_code=order_code,
            idempotency_key=idempotency_key,
            user_id=str(data.user_id) if data.user_id else None,
            customer_snapshot=data.customer_snapshot,
            tenant_id=data.tenant_id,
            tenant_name_snapshot=data.tenant_name_snapshot,
            status=OrderStatus.PENDING.value,
            delivery_method=data.delivery_method.value,
            address_snapshot=data.address_snapshot,
            pickup_snapshot=data.pickup_snapshot,
            subtotal=money(data.subtotal),
            delivery_fee=money(data.delivery_fee),
            total=money(data.total),
            # Frais client figés (vérifiés par OrderCreateRequest._check_fees)
            seller_subtotal=data.seller_subtotal,
            service_fee_amount=data.service_fee_amount,
            maishapay_fee_amount=data.maishapay_fee_amount,
            zariha_fee_amount=data.zariha_fee_amount,
            maishapay_fee_pct=data.maishapay_fee_pct,
            zariha_fee_pct=data.zariha_fee_pct,
            fee_schedule_id=data.fee_schedule_id,
            currency=data.currency,
            payment_method=data.payment_method,
            payment_timing=data.payment_timing,
            # Jamais repris de la requête : seul payment.completed passe PAID.
            payment_status="UNPAID",
        )

        for item in data.items_snapshot:
            order.items.append(
                OrderItem(
                    product_id=str(item.product_id),
                    variant_id=str(item.variant_id) if item.variant_id else None,
                    selected_attributes=item.selected_attributes,
                    title_snapshot=item.title_snapshot,
                    image_snapshot=item.image_snapshot,
                    unit_price_snapshot=money(item.unit_price_snapshot),
                    seller_unit_price=money(item.seller_unit_price) if item.seller_unit_price is not None else None,
                    qty=item.qty,
                    line_total=money(item.line_total),
                )
            )

        order.events.append(
            OrderEvent(
                event_type=OrderEventType.CREATED.value,
                triggered_by=str(data.user_id) if data.user_id else None,
                metadata_={
                    "cart_id": str(data.cart_id) if data.cart_id else None,
                    "tenant_id": data.tenant_id,
                },
            )
        )

        # Pas de session.begin() explicite : la session est déjà autobegun par le
        # SELECT d'idempotency ci-dessus (SQLAlchemy 2.x). Un begin() explicite
        # lèverait InvalidRequestError. On passe par repository.create() qui fait
        # add + commit + refetch — le pattern utilisé partout ailleurs.
        try:
            created = await self.repository.create(order)
        except SQLAlchemyError as exc:
            await self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="La commande n'a pas pu être créée. Réessayez dans un instant.",
            ) from exc

        if created is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="La commande n'a pas pu être créée. Réessayez dans un instant.",
            )
        await self._notify_order_created(created)
        return created

    async def get_order(self, order_id: UUID) -> Order:
        order = await self.repository.get_by_id(str(order_id))
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Commande introuvable.",
            )
        return order

    async def get_order_for_actor(self, order_id: UUID, actor: dict[str, Any]) -> Order:
        order = await self.repository.get_by_id_without_details(str(order_id))
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Commande introuvable.",
            )

        await self._validate_read_access(order=order, actor=actor)

        full_order = await self.repository.get_by_id(str(order_id))
        if full_order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Commande introuvable.",
            )
        return full_order

    async def track_guest_order(self, order_code: str, email: str) -> Order:
        """Suivi guest (F7) : retrouve une commande par order_code + email.
        Endpoint public — aucun détail n'est divulgué si la paire ne matche pas
        (même 404 « introuvable »). L'email du snapshot est comparé sans
        tenir compte de la casse."""
        order = await self.repository.get_by_order_code(order_code.upper())
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Commande introuvable",
            )

        snapshot_email = (order.customer_snapshot or {}).get("email")
        if not snapshot_email or snapshot_email.lower() != email.strip().lower():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Commande introuvable",
            )

        return order

    async def list_customer_orders(
        self,
        *,
        actor: dict[str, Any],
        status_filter: OrderStatus | None,
        page: int,
        limit: int,
    ) -> CustomerOrderListResponse:
        self._validate_customer_list_actor(actor)

        user_id = str(actor["user_id"])
        status_value = status_filter.value if status_filter else None
        offset = (page - 1) * limit

        total = await self.repository.count_by_user(
            user_id=user_id,
            status_filter=status_value,
        )
        rows = await self.repository.list_by_user(
            user_id=user_id,
            status_filter=status_value,
            limit=limit,
            offset=offset,
        )

        return CustomerOrderListResponse(
            data=[
                CustomerOrderListItem(
                    id=order.id,
                    order_code=order.order_code,
                    tenant_id=order.tenant_id,
                    tenant_name=order.tenant_name_snapshot,
                    status=OrderStatus(order.status),
                    total=order.total,
                    currency=order.currency,
                    items_count=items_count,
                    payment_status=order.payment_status,
                    created_at=order.created_at,
                )
                for order, items_count in rows
            ],
            total=total,
            page=page,
            limit=limit,
        )

    async def list_tenant_orders(
        self,
        *,
        actor: dict[str, Any],
        status_filter: OrderStatus | None,
        page: int,
        limit: int,
        sort: str,
        unpaid_delivered: bool = False,
    ) -> TenantOrderListResponse:
        tenant_id = await self._resolve_owner_tenant_id(actor)
        status_value = status_filter.value if status_filter else None
        offset = (page - 1) * limit

        total = await self.repository.count_by_tenant(
            tenant_id=tenant_id,
            status_filter=status_value,
            unpaid_delivered=unpaid_delivered,
        )
        orders = await self.repository.list_by_tenant(
            tenant_id=tenant_id,
            status_filter=status_value,
            limit=limit,
            offset=offset,
            sort=sort,
            unpaid_delivered=unpaid_delivered,
        )

        return TenantOrderListResponse(
            data=[
                TenantOrderListItem(
                    id=order.id,
                    order_code=order.order_code,
                    user_id=order.user_id,
                    status=OrderStatus(order.status),
                    delivery_method=order.delivery_method,
                    address_snapshot=order.address_snapshot,
                    pickup_snapshot=order.pickup_snapshot,
                    subtotal=order.subtotal,
                    delivery_fee=order.delivery_fee,
                    total=order.total,
                    seller_subtotal=order.seller_subtotal,
                    service_fee_amount=order.service_fee_amount,
                    currency=order.currency,
                    payment_status=order.payment_status,
                    payment_timing=order.payment_timing,
                    items=order.items,
                    created_at=order.created_at,
                )
                for order in orders
            ],
            total=total,
            page=page,
            limit=limit,
        )

    async def get_tenant_order_stats(self, actor: dict[str, Any]) -> TenantOrderStatsResponse:
        tenant_id = await self._resolve_owner_tenant_id(actor)

        total = await self.repository.count_by_tenant(tenant_id=tenant_id)
        pending = await self.repository.count_by_tenant(tenant_id=tenant_id, status_filter="PENDING")
        confirmed = await self.repository.count_by_tenant(tenant_id=tenant_id, status_filter="CONFIRMED")
        shipped = await self.repository.count_by_tenant(tenant_id=tenant_id, status_filter="SHIPPED")
        delivered = await self.repository.count_by_tenant(tenant_id=tenant_id, status_filter="DELIVERED")
        cancelled = await self.repository.count_by_tenant(tenant_id=tenant_id, status_filter="CANCELLED")
        revenue_delivered = await self.repository.revenue_for_tenant(tenant_id=tenant_id)

        return TenantOrderStatsResponse(
            total=total,
            pending=pending,
            confirmed=confirmed,
            shipped=shipped,
            delivered=delivered,
            cancelled=cancelled,
            revenue_delivered=revenue_delivered,
        )

    async def list_admin_orders(
        self,
        *,
        actor: dict[str, Any],
        tenant_id: int | None = None,
        user_id: UUID | None = None,
        status_filter: OrderStatus | None = None,
        from_date: date | None = None,
        to_date: date | None = None,
        page: int = 1,
        limit: int = 20,
        refund_required: bool = False,
        unpaid_delivered: bool = False,
    ) -> AdminOrderListResponse:
        self._require_roles(actor.get("role"), {UserRole.admin.value})
        from_dt = datetime.combine(from_date, datetime.min.time()) if from_date else None
        to_dt = datetime.combine(to_date, datetime.max.time()) if to_date else None
        offset = (page - 1) * limit

        total = await self.repository.count_for_admin(
            tenant_id=tenant_id,
            user_id=str(user_id) if user_id else None,
            status_filter=status_filter.value if status_filter else None,
            from_created_at=from_dt,
            to_created_at=to_dt,
            refund_required=refund_required,
            unpaid_delivered=unpaid_delivered,
        )
        orders = await self.repository.list_for_admin(
            tenant_id=tenant_id,
            user_id=str(user_id) if user_id else None,
            status_filter=status_filter.value if status_filter else None,
            from_created_at=from_dt,
            to_created_at=to_dt,
            refund_required=refund_required,
            unpaid_delivered=unpaid_delivered,
            limit=limit,
            offset=offset,
        )

        return AdminOrderListResponse(
            data=[
                AdminOrderListItem(
                    id=o.id,
                    order_code=o.order_code,
                    user_id=o.user_id,
                    customer_snapshot=o.customer_snapshot,
                    tenant_id=o.tenant_id,
                    tenant_name=o.tenant_name_snapshot,
                    status=OrderStatus(o.status),
                    payment_status=o.payment_status,
                    total=o.total,
                    currency=o.currency,
                    created_at=o.created_at,
                )
                for o in orders
            ],
            total=total,
            page=page,
            limit=limit,
        )

    async def get_admin_order_stats(
        self,
        *,
        actor: dict[str, Any],
        from_date: date | None = None,
        to_date: date | None = None,
    ) -> AdminOrderStatsResponse:
        self._require_roles(actor.get("role"), {UserRole.admin.value})
        from_dt = datetime.combine(from_date, datetime.min.time()) if from_date else None
        to_dt = datetime.combine(to_date, datetime.max.time()) if to_date else None

        counts = await self.repository.count_by_status_for_admin_stats(
            from_created_at=from_dt,
            to_created_at=to_dt,
        )
        revenue = await self.repository.delivered_revenue_for_admin_stats(
            from_created_at=from_dt,
            to_created_at=to_dt,
        )
        cutoff = datetime.utcnow() - timedelta(days=2)
        late = await self.repository.count_late_confirmed_orders(cutoff=cutoff)

        return AdminOrderStatsResponse(
            period=AdminOrderStatsPeriod(from_date=from_date, to=to_date),
            counts=AdminOrderStatsCounts(
                total=sum(counts.values()),
                pending=counts.get("PENDING", 0),
                confirmed=counts.get("CONFIRMED", 0),
                shipped=counts.get("SHIPPED", 0),
                delivered=counts.get("DELIVERED", 0),
                cancelled=counts.get("CANCELLED", 0),
            ),
            revenue=AdminOrderStatsRevenue(gross=revenue),
            late_orders=late,
        )

    async def update_order_status(
        self,
        order_id: UUID,
        data: OrderStatusUpdateRequest,
        actor: dict[str, Any],
    ) -> OrderStatusUpdateResponse:
        order = await self.repository.get_by_id(str(order_id))
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Commande introuvable.",
            )

        current_status = OrderStatus(order.status)
        target_status = data.status
        role = await self._validate_status_update_actor(order=order, actor=actor)

        if not is_valid_transition(current_status, target_status, role):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Transition {current_status.value} -> "
                    f"{target_status.value} non autorisee"
                ),
            )
        self._ensure_paid_before_fulfillment(order, target_status)

        triggered_by = self._actor_user_id(actor)
        if target_status == OrderStatus.CANCELLED:
            self._ensure_customer_may_cancel(order, role)
            self._apply_cancellation(
                order=order,
                cancellation_reason=self._status_update_cancellation_reason(data),
                cancelled_by=triggered_by,
            )

        event = OrderEvent(
            event_type=EVENT_BY_STATUS[target_status].value,
            triggered_by=str(triggered_by) if triggered_by else None,
            metadata_=data.metadata,
        )
        order.status = target_status.value
        order.events.append(event)

        try:
            updated = await self.repository.save(order)
        except SQLAlchemyError as exc:
            await self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Le statut n'a pas pu être mis à jour. Réessayez dans un instant.",
            ) from exc

        if target_status == OrderStatus.CANCELLED:
            await self._ensure_cancellation_refund(updated)
        await self._notify_order_status_changed(updated)

        return OrderStatusUpdateResponse(
            id=updated.id,
            status=OrderStatus(updated.status),
            updated_at=updated.updated_at,
            event=OrderStatusUpdateEventRead(
                event_type=event.event_type,
                created_at=event.created_at,
            ),
        )

    async def cancel_order_dedicated(
        self,
        order_id: UUID,
        data: OrderCancelDedicatedRequest,
        actor: dict[str, Any],
    ) -> OrderCancelDedicatedResponse:
        order = await self.repository.get_by_id(str(order_id))
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Commande introuvable.",
            )

        role = await self._validate_dedicated_cancel_actor(order=order, actor=actor)
        current_status = OrderStatus(order.status)
        self._validate_dedicated_cancel_rule(current_status=current_status, role=role)
        self._ensure_customer_may_cancel(order, role)

        triggered_by = self._actor_user_id(actor)
        self._apply_cancellation(
            order=order,
            cancellation_reason=data.reason,
            cancelled_by=triggered_by,
        )
        order.status = OrderStatus.CANCELLED.value
        order.events.append(
            OrderEvent(
                event_type=OrderEventType.CANCELLED.value,
                triggered_by=str(triggered_by),
                metadata_=self._dedicated_cancel_metadata(
                    reason=data.reason,
                    previous_status=current_status,
                ),
            )
        )

        try:
            updated = await self.repository.save(order)
        except SQLAlchemyError as exc:
            await self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="L'annulation a échoué. Réessayez dans un instant.",
            ) from exc

        # Réincrémente le stock (best-effort)
        await restore_stock([
            {"product_id": item.product_id, "qty": item.qty, "variant_id": item.variant_id}
            for item in order.items
        ])

        await self._ensure_cancellation_refund(updated)
        await self._notify_order_cancelled(updated)

        return OrderCancelDedicatedResponse(
            id=updated.id,
            status=OrderStatus(updated.status),
            cancellation_reason=updated.cancellation_reason,
            cancelled_by=UUID(updated.cancelled_by),
            updated_at=updated.updated_at,
        )


    async def transition_order(
        self,
        order_id: UUID,
        data: OrderTransitionRequest,
        actor: dict[str, Any] | None = None,
    ) -> Order:
        order = await self.get_order(order_id)
        await self._validate_actor_for_action(order=order, action=data.action, actor=actor)
        target_status = next_status(order.status, data.action)
        self._ensure_paid_before_fulfillment(order, target_status)
        triggered_by = data.triggered_by or self._actor_user_id(actor)

        if target_status == OrderStatus.CANCELLED:
            self._ensure_customer_may_cancel(order, actor.get("role") if actor else None)
            self._apply_cancellation(
                order=order,
                cancellation_reason=data.cancellation_reason,
                cancelled_by=triggered_by,
            )

        order.status = target_status.value
        order.events.append(
            OrderEvent(
                event_type=EVENT_BY_STATUS[target_status].value,
                triggered_by=str(triggered_by) if triggered_by else None,
                metadata_=data.metadata,
            )
        )
        saved = await self.repository.save(order)

        if target_status == OrderStatus.CANCELLED:
            # Service actors (cart rollback) call restore_stock_batch themselves — skip here
            # to avoid double-restoration. Only restore for human-initiated cancellations.
            actor_type = actor.get("actor_type") if actor else None
            if actor_type != "service":
                await restore_stock([
                    {"product_id": item.product_id, "qty": item.qty, "variant_id": item.variant_id}
                    for item in order.items
                ])
            await self._ensure_cancellation_refund(saved)
            await self._notify_order_cancelled(saved)
        else:
            await self._notify_order_status_changed(saved)

        return saved

    async def cancel_order(
        self,
        order_id: UUID,
        data: OrderCancelRequest | None = None,
        actor: dict[str, Any] | None = None,
    ) -> Order:
        order = await self.get_order(order_id)
        cancel_data = data or OrderCancelRequest()
        actor_id = (
            cancel_data.cancelled_by
            or self._actor_user_id(actor)
            or (UUID(order.user_id) if order.user_id else None)
        )

        request = OrderTransitionRequest(
            action=OrderAction.CANCEL,
            triggered_by=actor_id,
            cancellation_reason=cancel_data.cancellation_reason,
            metadata=cancel_data.metadata,
        )
        return await self.transition_order(order_id, request, actor=actor)

    @staticmethod
    def _ensure_customer_may_cancel(order: Order, role: str | None) -> None:
        """Commande déjà payée : le client passe par une réclamation (remboursement
        manuel), il ne l'annule pas lui-même. La boutique et l'admin le peuvent."""
        if role == UserRole.customer.value and order.payment_status == "PAID":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cette commande est déjà payée : contactez refund@zariha.com pour l'annuler et être remboursé.",
            )

    def _apply_cancellation(
        self,
        *,
        order: Order,
        cancellation_reason: str | None,
        cancelled_by: UUID | None,
    ) -> None:
        if not cancellation_reason:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Indiquez le motif de l'annulation.",
            )
        if cancelled_by is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="cancelled_by is required when cancelling an order",
            )

        order.cancellation_reason = cancellation_reason
        order.cancelled_by = str(cancelled_by)

    async def _notify_order_created(self, order: Order) -> None:
        # PAY_NOW : ni le client ni la boutique ne sont prévenus à la création.
        # Le client reçoit l'email de paiement confirmé (payment service) et la
        # boutique est prévenue à ce moment-là (notify_paid_order_to_tenant) :
        # une commande abandonnée sur MaishaPay ne doit pas l'alerter.
        if order.payment_timing == "PAY_NOW":
            return
        contact, owner = await self._get_tenant_owner_contact(order)
        await self.notifications.send_order_email(
            order=order,
            event_type="order.created",
            template_key="order_created",
            variables=_shop_contact_variables(owner),
        )
        await self._notify_tenant_order_received(order, contact=contact, owner=owner)

    async def notify_paid_order_to_tenant(self, order_id: str) -> None:
        """Commande PAY_NOW tout juste payée : la boutique peut la préparer."""
        order = await self.repository.get_by_id(str(order_id))
        if order is not None:
            await self._notify_tenant_order_received(order)

    async def _notify_tenant_order_received(
        self,
        order: Order,
        *,
        contact=None,
        owner=None,
    ) -> None:
        if contact is None or owner is None:
            contact, owner = await self._get_tenant_owner_contact(order)
        if not contact:
            return
        if not owner:
            return

        owner_name = " ".join(part for part in [owner.first_name, owner.last_name] if part) or None
        await self.notifications.send_tenant_order_received_email(
            order=order,
            recipient=str(owner.email),
            owner_name=owner_name,
        )

    async def _get_tenant_owner_contact(self, order: Order):
        contact = await self.tenants.get_notification_contact(order.tenant_id)
        if not contact:
            return None, None
        owner = await self.users.get_user_contact(contact.owner_user_id)
        return contact, owner

    async def _notify_order_status_changed(self, order: Order) -> None:
        if order.status == OrderStatus.CANCELLED.value:
            await self._notify_order_cancelled(order)
            return

        await self.notifications.send_order_email(
            order=order,
            event_type=f"order.{order.status.lower()}",
            template_key="order_status_updated",
            event_suffix=order.status.lower(),
        )

    async def _notify_order_cancelled(self, order: Order) -> None:
        await self.notifications.send_order_email(
            order=order,
            event_type="order.cancelled",
            template_key="order_cancelled",
        )

    def _check_forced_failure(self, data: OrderCreateRequest) -> None:
        from app.core.config import settings
        if settings.environment not in {"development", "test"}:
            return
        pickup_info = data.pickup_snapshot or data.pickup_info or {}
        if pickup_info.get("force_fail_tenant_id") == data.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Forced order failure",
            )

    def _validate_create_actor(
        self,
        *,
        data: OrderCreateRequest,
        actor: dict[str, Any] | None,
    ) -> None:
        # Defense-in-depth (la dépendance router filtre déjà) : seul le checkout
        # cart, authentifié par token de service, peut créer une commande.
        if not actor or actor.get("actor_type") != "service":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Order creation is reserved to the checkout service",
            )

    def _actor_user_id(self, actor: dict[str, Any] | None) -> UUID | None:
        if not actor:
            return None
        return actor.get("user_id")

    @staticmethod
    def _ensure_paid_before_fulfillment(order: Order, target_status: OrderStatus) -> None:
        """« Payer maintenant » : pas de confirmation, d'expédition ni de
        livraison tant que le paiement n'est pas confirmé (sinon la boutique
        livre gratuitement). « À la livraison » : le client paie à la réception."""
        fulfillment = {OrderStatus.CONFIRMED, OrderStatus.SHIPPED, OrderStatus.DELIVERED}
        if (
            target_status in fulfillment
            and order.payment_timing == "PAY_NOW"
            and order.payment_status != "PAID"
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Paiement non confirmé : la commande ne peut pas encore être traitée",
            )

    async def _validate_actor_for_action(
        self,
        *,
        order: Order,
        action: OrderAction,
        actor: dict[str, Any] | None,
    ) -> None:
        role = actor.get("role") if actor else None
        actor_id = self._actor_user_id(actor)
        current_status = OrderStatus(order.status)

        if action in {OrderAction.CONFIRM, OrderAction.SHIP, OrderAction.DELIVER}:
            self._require_roles(role, {UserRole.admin.value, UserRole.owner.value})
            if role == UserRole.owner.value:
                await self._validate_owner_order_scope(order=order, actor=actor)
            return

        if action != OrderAction.CANCEL:
            return

        if current_status == OrderStatus.PENDING:
            if role is None:
                return
            self._require_roles(
                role,
                {UserRole.customer.value, UserRole.admin.value, UserRole.owner.value},
            )
            if role == UserRole.customer.value and str(actor_id) != order.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Seules vos commandes en attente peuvent être annulées.",
                )
            if role == UserRole.owner.value:
                await self._validate_owner_order_scope(order=order, actor=actor)
            return

        if current_status == OrderStatus.CONFIRMED:
            self._require_roles(role, {UserRole.admin.value})

    async def _validate_status_update_actor(self, *, order: Order, actor: dict[str, Any]) -> str:
        role = actor.get("role")
        actor_id = self._actor_user_id(actor)

        if role == UserRole.admin.value:
            return role

        if role == UserRole.owner.value:
            await self._validate_owner_order_scope(order=order, actor=actor)
            return role

        if role == UserRole.customer.value:
            if str(actor_id) != order.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cette commande n'appartient pas à votre compte.",
                )
            return role

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vous n'avez pas l'autorisation d'effectuer cette action.",
        )

    async def _validate_owner_order_scope(self, *, order: Order, actor: dict[str, Any]) -> None:
        # Le tenant du owner est résolu côté serveur (service tenant, Bearer forwardé),
        # jamais à partir du header X-Tenant-Id du client (IDOR C2).
        actor_tenant_id = await self._resolve_owner_tenant_id(actor)
        if actor_tenant_id != order.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cette commande ne concerne pas votre boutique.",
            )

    def _status_update_cancellation_reason(self, data: OrderStatusUpdateRequest) -> str:
        metadata_reason = data.metadata.get("cancellation_reason") or data.metadata.get("reason")
        metadata_note = data.metadata.get("note")
        return data.cancellation_reason or metadata_reason or metadata_note or "Order cancelled"

    async def _ensure_cancellation_refund(self, order: Order) -> None:
        """Annulée alors que payée → remboursement accordé d'office (best-effort :
        le filtre admin « Remboursement requis » reste le filet de sécurité)."""
        try:
            from app.services.refund_service import RefundService
            await RefundService(self.db).ensure_cancellation_refund(order)
        except Exception as exc:  # noqa: BLE001
            await self.db.rollback()
            logger.error("remboursement auto non créé order_id=%s: %s", order.id, exc)

    def _require_roles(self, role: str | None, allowed_roles: set[str]) -> None:
        if role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Vous n'avez pas l'autorisation d'effectuer cette action.",
            )

    async def _validate_read_access(self, *, order: Order, actor: dict[str, Any]) -> None:
        role = actor.get("role")
        actor_id = self._actor_user_id(actor)

        if role == UserRole.admin.value:
            return

        if role == UserRole.customer.value:
            if str(actor_id) != order.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cette commande n'appartient pas à votre compte.",
                )
            return

        if role == UserRole.owner.value:
            # Un owner peut voir ses propres achats (en tant que client)
            if str(actor_id) == order.user_id:
                return

            # Tenant résolu côté serveur depuis le Bearer (IDOR C2) :
            # le header X-Tenant-Id fourni par le client n'est plus une source de confiance.
            actor_tenant_id = await self._resolve_owner_tenant_id(actor)

            if actor_tenant_id != order.tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cette commande ne concerne pas votre boutique.",
                )
            return

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vous n'avez pas l'autorisation d'effectuer cette action.",
        )

    def _validate_customer_list_actor(self, actor: dict[str, Any]) -> None:
        if actor.get("role") not in {UserRole.customer.value, UserRole.owner.value}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Connectez-vous avec un compte client ou vendeur pour voir vos commandes.",
            )
        if not actor.get("user_id"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Votre session n'est plus valide. Reconnectez-vous.",
            )

    async def _validate_dedicated_cancel_actor(self, *, order: Order, actor: dict[str, Any]) -> str:
        role = actor.get("role")

        if role == UserRole.admin.value:
            return role

        if role == UserRole.owner.value:
            await self._validate_owner_order_scope(order=order, actor=actor)
            return role

        if role == UserRole.customer.value:
            actor_id = self._actor_user_id(actor)
            if str(actor_id) != order.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Vous ne pouvez annuler que vos propres commandes.",
                )
            return role

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Vous n'avez pas l'autorisation d'effectuer cette action.",
        )

    def _validate_dedicated_cancel_rule(self, *, current_status: OrderStatus, role: str) -> None:
        if not is_valid_transition(current_status, OrderStatus.CANCELLED, role):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Cette commande ne peut plus être annulée (statut : {current_status.value}).",
            )

    def _dedicated_cancel_metadata(self, *, reason: str, previous_status: OrderStatus) -> dict[str, Any]:
        return {
            "reason": reason,
            "previous_status": previous_status.value,
        }

    async def _resolve_owner_tenant_id(self, actor: dict[str, Any]) -> int:
        """
        Résout le tenant du owner à PARTIR DU SERVEUR (service tenant, Bearer forwardé).
        On ne fait plus confiance au header X-Tenant-Id du client (IDOR C2).
        """
        if actor.get("role") != UserRole.owner.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Réservé aux vendeurs.",
            )

        token = actor.get("token")
        if not token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Connectez-vous pour continuer.",
            )

        tenant = await TenantClient().get_owner_tenant(token)
        if tenant is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Aucune boutique associée à cet owner — accès refusé",
            )
        try:
            return int(tenant["id"])
        except (KeyError, TypeError, ValueError):
            logger.error("SECURITY tenant/me response inattendue tenant=%s", tenant)
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Résolution de boutique impossible",
            )


def _shop_contact_variables(owner) -> dict[str, Any]:
    email = str(owner.email) if owner and owner.email else ""
    phone = owner.phone_number if owner and owner.phone_number else ""
    return {
        "has_shop_contact": bool(email or phone),
        "has_shop_email": bool(email),
        "has_shop_phone": bool(phone),
        "shop_contact_email": email,
        "shop_contact_phone": phone,
    }

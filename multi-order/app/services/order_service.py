from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.catalog_client import restore_stock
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
    money,
)
from app.enums.order_action import OrderAction
from app.enums.order_event_type import OrderEventType
from app.enums.order_status import OrderStatus
from app.enums.user_role import UserRole
from app.repositories.order_repository import OrderRepository
from app.services.order_state_machine import EVENT_BY_STATUS, is_valid_transition, next_status


class OrderService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.repository = OrderRepository(db)

    async def create_order(
        self,
        data: OrderCreateRequest,
        actor: dict[str, Any] | None = None,
    ) -> Order:
        self._check_forced_failure(data)
        self._validate_create_actor(data=data, actor=actor)

        order = Order(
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
            currency=data.currency,
        )

        for item in data.items_snapshot:
            order.items.append(
                OrderItem(
                    product_id=str(item.product_id),
                    title_snapshot=item.title_snapshot,
                    image_snapshot=item.image_snapshot,
                    unit_price_snapshot=money(item.unit_price_snapshot),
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

        try:
            async with self.db.begin():
                self.db.add(order)
                await self.db.flush()
        except SQLAlchemyError as exc:
            await self.db.rollback()
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Order creation failed",
            ) from exc

        created = await self.repository.get_by_id(str(order.id))
        if created is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Order creation failed",
            )
        return created

    async def get_order(self, order_id: UUID) -> Order:
        order = await self.repository.get_by_id(str(order_id))
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found",
            )
        return order

    async def get_order_for_actor(self, order_id: UUID, actor: dict[str, Any]) -> Order:
        order = await self.repository.get_by_id_without_details(str(order_id))
        if order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found",
            )

        self._validate_read_access(order=order, actor=actor)

        full_order = await self.repository.get_by_id(str(order_id))
        if full_order is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Order not found",
            )
        return full_order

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
                    tenant_id=order.tenant_id,
                    tenant_name=order.tenant_name_snapshot,
                    status=OrderStatus(order.status),
                    total=order.total,
                    currency=order.currency,
                    items_count=items_count,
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
    ) -> TenantOrderListResponse:
        tenant_id = self._resolve_owner_tenant_id(actor)
        status_value = status_filter.value if status_filter else None
        offset = (page - 1) * limit

        total = await self.repository.count_by_tenant(
            tenant_id=tenant_id,
            status_filter=status_value,
        )
        orders = await self.repository.list_by_tenant(
            tenant_id=tenant_id,
            status_filter=status_value,
            limit=limit,
            offset=offset,
            sort=sort,
        )

        return TenantOrderListResponse(
            data=[
                TenantOrderListItem(
                    id=order.id,
                    user_id=order.user_id,
                    status=OrderStatus(order.status),
                    delivery_method=order.delivery_method,
                    address_snapshot=order.address_snapshot,
                    pickup_snapshot=order.pickup_snapshot,
                    subtotal=order.subtotal,
                    delivery_fee=order.delivery_fee,
                    total=order.total,
                    currency=order.currency,
                    items=order.items,
                    created_at=order.created_at,
                )
                for order in orders
            ],
            total=total,
            page=page,
            limit=limit,
        )

    async def list_admin_orders(
        self,
        *,
        actor: dict[str, Any],
        tenant_id: int | None,
        user_id: UUID | None,
        status_filter: OrderStatus | None,
        from_date: date | None,
        to_date: date | None,
        page: int,
        limit: int,
    ) -> AdminOrderListResponse:
        self._validate_admin_actor(actor)

        from_created_at = self._start_of_day(from_date) if from_date else None
        to_created_at = self._end_of_day(to_date) if to_date else None
        if from_created_at and to_created_at and from_created_at > to_created_at:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="from date must be before or equal to to date",
            )

        status_value = status_filter.value if status_filter else None
        user_id_value = str(user_id) if user_id else None
        offset = (page - 1) * limit

        total = await self.repository.count_for_admin(
            tenant_id=tenant_id,
            user_id=user_id_value,
            status_filter=status_value,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
        )
        orders = await self.repository.list_for_admin(
            tenant_id=tenant_id,
            user_id=user_id_value,
            status_filter=status_value,
            from_created_at=from_created_at,
            to_created_at=to_created_at,
            limit=limit,
            offset=offset,
        )

        return AdminOrderListResponse(
            data=[
                AdminOrderListItem(
                    id=order.id,
                    user_id=order.user_id,
                    tenant_id=order.tenant_id,
                    status=OrderStatus(order.status),
                    total=order.total,
                    currency=order.currency,
                    created_at=order.created_at,
                )
                for order in orders
            ],
            total=total,
            page=page,
            limit=limit,
        )

    async def get_admin_order_stats(
        self,
        *,
        actor: dict[str, Any],
        from_date: date | None,
        to_date: date | None,
    ) -> AdminOrderStatsResponse:
        self._validate_admin_actor(actor)

        from_created_at = self._start_of_day(from_date) if from_date else None
        to_created_at = self._end_of_day(to_date) if to_date else None
        if from_created_at and to_created_at and from_created_at > to_created_at:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="from date must be before or equal to to date",
            )

        counts_by_status = await self.repository.count_by_status_for_admin_stats(
            from_created_at=from_created_at,
            to_created_at=to_created_at,
        )
        gross_revenue = await self.repository.delivered_revenue_for_admin_stats(
            from_created_at=from_created_at,
            to_created_at=to_created_at,
        )
        late_orders = await self.repository.count_late_confirmed_orders(
            cutoff=datetime.now(timezone.utc) - timedelta(days=3),
        )

        pending = counts_by_status.get(OrderStatus.PENDING.value, 0)
        confirmed = counts_by_status.get(OrderStatus.CONFIRMED.value, 0)
        shipped = counts_by_status.get(OrderStatus.SHIPPED.value, 0)
        delivered = counts_by_status.get(OrderStatus.DELIVERED.value, 0)
        cancelled = counts_by_status.get(OrderStatus.CANCELLED.value, 0)

        return AdminOrderStatsResponse(
            period=AdminOrderStatsPeriod(from_date=from_date, to=to_date),
            counts=AdminOrderStatsCounts(
                total=pending + confirmed + shipped + delivered + cancelled,
                pending=pending,
                confirmed=confirmed,
                shipped=shipped,
                delivered=delivered,
                cancelled=cancelled,
            ),
            revenue=AdminOrderStatsRevenue(gross=money(gross_revenue), currency="USD"),
            late_orders=late_orders,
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
                detail="Order not found",
            )

        current_status = OrderStatus(order.status)
        target_status = data.status
        role = self._validate_status_update_actor(order=order, actor=actor)

        if not is_valid_transition(current_status, target_status, role):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Transition {current_status.value} -> "
                    f"{target_status.value} non autorisee"
                ),
            )

        triggered_by = self._actor_user_id(actor)
        if target_status == OrderStatus.CANCELLED:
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
                detail="Order status update failed",
            ) from exc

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
                detail="Order not found",
            )

        role = self._validate_dedicated_cancel_actor(order=order, actor=actor)
        current_status = OrderStatus(order.status)
        self._validate_dedicated_cancel_rule(current_status=current_status, role=role)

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
                detail="Order cancellation failed",
            ) from exc

        # Réincrémente le stock (best-effort)
        await restore_stock([
            {"product_id": item.product_id, "qty": item.qty}
            for item in order.items
        ])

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
        self._validate_actor_for_action(order=order, action=data.action, actor=actor)
        target_status = next_status(order.status, data.action)
        triggered_by = data.triggered_by or self._actor_user_id(actor)

        if target_status == OrderStatus.CANCELLED:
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

        # Réincrémente le stock si annulation (best-effort)
        if target_status == OrderStatus.CANCELLED:
            await restore_stock([
                {"product_id": item.product_id, "qty": item.qty}
                for item in order.items
            ])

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
                detail="cancellation_reason is required when cancelling an order",
            )
        if cancelled_by is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="cancelled_by is required when cancelling an order",
            )

        order.cancellation_reason = cancellation_reason
        order.cancelled_by = str(cancelled_by)

    def _check_forced_failure(self, data: OrderCreateRequest) -> None:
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
        if not actor:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Order creation requires a bearer token",
            )

        if actor.get("actor_type") == "service":
            return

        role = actor.get("role")
        actor_id = self._actor_user_id(actor)
        if role not in {UserRole.customer.value, UserRole.admin.value}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )
        if role == UserRole.customer.value and data.user_id and actor_id != data.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Customers can only create their own orders",
            )

    def _actor_user_id(self, actor: dict[str, Any] | None) -> UUID | None:
        if not actor:
            return None
        return actor.get("user_id")

    def _validate_actor_for_action(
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
                self._validate_owner_order_scope(order=order, actor=actor)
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
                    detail="Customers can only cancel their own pending orders",
                )
            if role == UserRole.owner.value:
                self._validate_owner_order_scope(order=order, actor=actor)
            return

        if current_status == OrderStatus.CONFIRMED:
            self._require_roles(role, {UserRole.admin.value})

    def _validate_status_update_actor(self, *, order: Order, actor: dict[str, Any]) -> str:
        role = actor.get("role")
        actor_id = self._actor_user_id(actor)

        if role == UserRole.admin.value:
            return role

        if role == UserRole.owner.value:
            self._validate_owner_order_scope(order=order, actor=actor)
            return role

        if role == UserRole.customer.value:
            if str(actor_id) != order.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Customers can only update their own orders",
                )
            return role

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )

    def _validate_owner_order_scope(self, *, order: Order, actor: dict[str, Any]) -> None:
        tenant_id = actor.get("tenant_id")
        try:
            actor_tenant_id = int(tenant_id)
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Owner tenant_id is required",
            )
        if actor_tenant_id != order.tenant_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Owners can only update orders for their tenant",
            )

    def _status_update_cancellation_reason(self, data: OrderStatusUpdateRequest) -> str:
        metadata_reason = data.metadata.get("cancellation_reason") or data.metadata.get("reason")
        metadata_note = data.metadata.get("note")
        return data.cancellation_reason or metadata_reason or metadata_note or "Order cancelled"

    def _validate_dedicated_cancel_actor(self, *, order: Order, actor: dict[str, Any]) -> str:
        role = actor.get("role")
        actor_id = self._actor_user_id(actor)

        if role == UserRole.admin.value:
            return role

        if role == UserRole.owner.value:
            self._validate_owner_order_scope(order=order, actor=actor)
            return role

        if role == UserRole.customer.value:
            if str(actor_id) != order.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Customers can only cancel their own orders",
                )
            return role

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )

    def _validate_dedicated_cancel_rule(
        self,
        *,
        current_status: OrderStatus,
        role: str,
    ) -> None:
        if current_status == OrderStatus.CANCELLED:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Order is already cancelled",
            )

        allowed_statuses_by_role = {
            UserRole.customer.value: {OrderStatus.PENDING},
            UserRole.owner.value: {OrderStatus.PENDING, OrderStatus.CONFIRMED},
            UserRole.admin.value: {
                OrderStatus.PENDING,
                OrderStatus.CONFIRMED,
                OrderStatus.SHIPPED,
            },
        }
        allowed_statuses = allowed_statuses_by_role.get(role, set())
        if current_status not in allowed_statuses:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{role} cannot cancel an order with status {current_status.value}",
            )

    def _dedicated_cancel_metadata(
        self,
        *,
        reason: str,
        previous_status: OrderStatus,
    ) -> dict[str, Any]:
        metadata: dict[str, Any] = {"reason": reason}
        if previous_status in {OrderStatus.CONFIRMED, OrderStatus.SHIPPED}:
            metadata["refund_required"] = True
            metadata["refund_status"] = "pending_payment_service"
        return metadata

    def _require_roles(self, role: str | None, allowed_roles: set[str]) -> None:
        if role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions",
            )

    def _validate_read_access(self, *, order: Order, actor: dict[str, Any]) -> None:
        role = actor.get("role")
        actor_id = self._actor_user_id(actor)

        if role == UserRole.admin.value:
            return

        if role == UserRole.customer.value:
            if str(actor_id) != order.user_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Customers can only read their own orders",
                )
            return

        if role == UserRole.owner.value:
            tenant_id = actor.get("tenant_id")
            try:
                actor_tenant_id = int(tenant_id)
            except (TypeError, ValueError):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Owner tenant_id is required",
                )

            if actor_tenant_id != order.tenant_id:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Owners can only read orders for their tenant",
                )
            return

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions",
        )

    def _validate_customer_list_actor(self, actor: dict[str, Any]) -> None:
        if actor.get("role") not in {UserRole.customer.value, UserRole.owner.value}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only customers and owners can list their orders",
            )
        if not actor.get("user_id"):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid authentication context",
            )

    def _resolve_owner_tenant_id(self, actor: dict[str, Any]) -> int:
        if actor.get("role") != UserRole.owner.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only owners can list tenant orders",
            )

        tenant_id = actor.get("tenant_id")
        try:
            return int(tenant_id)
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Owner tenant_id is required",
            )

    def _validate_admin_actor(self, actor: dict[str, Any]) -> None:
        if actor.get("role") != UserRole.admin.value:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only admins can list all platform orders",
            )

    def _start_of_day(self, value: date) -> datetime:
        return datetime.combine(value, time.min, tzinfo=timezone.utc)

    def _end_of_day(self, value: date) -> datetime:
        return datetime.combine(value, time.max, tzinfo=timezone.utc)

"""Initial order tables.

Revision ID: 000_initial_order_tables
Revises:
Create Date: 2026-05-18 00:00:00.000000
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "000_initial_order_tables"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "orders",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False),
        sa.Column("tenant_name_snapshot", sa.String(length=255), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("delivery_method", sa.String(length=16), nullable=False),
        sa.Column(
            "address_snapshot",
            postgresql.JSONB(astext_type=sa.Text(), none_as_null=True),
            nullable=True,
        ),
        sa.Column(
            "pickup_snapshot",
            postgresql.JSONB(astext_type=sa.Text(), none_as_null=True),
            nullable=True,
        ),
        sa.Column("subtotal", sa.Numeric(12, 2), nullable=False),
        sa.Column("delivery_fee", sa.Numeric(12, 2), nullable=False),
        sa.Column("total", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("cancellation_reason", sa.Text(), nullable=True),
        sa.Column("cancelled_by", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "status IN ('PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED')",
            name="ck_orders_status",
        ),
        sa.CheckConstraint(
            "delivery_method IN ('HOME', 'PICKUP')",
            name="ck_orders_delivery_method",
        ),
        sa.CheckConstraint(
            """
            (
              delivery_method = 'HOME'
              AND address_snapshot IS NOT NULL
              AND pickup_snapshot IS NULL
            )
            OR
            (
              delivery_method = 'PICKUP'
              AND pickup_snapshot IS NOT NULL
              AND address_snapshot IS NULL
            )
            """,
            name="ck_orders_delivery_snapshot",
        ),
        sa.CheckConstraint(
            """
            status != 'CANCELLED'
            OR (cancellation_reason IS NOT NULL AND cancelled_by IS NOT NULL)
            """,
            name="ck_orders_cancelled_requires_reason_and_actor",
        ),
        sa.CheckConstraint("subtotal >= 0", name="ck_orders_subtotal_non_negative"),
        sa.CheckConstraint("delivery_fee >= 0", name="ck_orders_delivery_fee_non_negative"),
        sa.CheckConstraint("total = subtotal + delivery_fee", name="ck_orders_total_matches_amounts"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_orders_user_status_created_at",
        "orders",
        ["user_id", "status", "created_at"],
    )
    op.create_index(
        "ix_orders_tenant_status_created_at",
        "orders",
        ["tenant_id", "status", "created_at"],
    )

    op.create_table(
        "order_items",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("order_id", sa.String(length=36), nullable=False),
        sa.Column("product_id", sa.String(length=36), nullable=False),
        sa.Column("title_snapshot", sa.String(length=200), nullable=False),
        sa.Column("unit_price_snapshot", sa.Numeric(12, 2), nullable=False),
        sa.Column("qty", sa.Integer(), nullable=False),
        sa.Column("line_total", sa.Numeric(12, 2), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("qty > 0", name="ck_order_items_qty_positive"),
        sa.CheckConstraint(
            "unit_price_snapshot >= 0",
            name="ck_order_items_unit_price_non_negative",
        ),
        sa.CheckConstraint(
            "line_total = unit_price_snapshot * qty",
            name="ck_order_items_line_total_matches_qty",
        ),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_order_items_order_id", "order_items", ["order_id"])
    op.create_index("ix_order_items_product_id", "order_items", ["product_id"])

    op.create_table(
        "order_events",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("order_id", sa.String(length=36), nullable=False),
        sa.Column("event_type", sa.String(length=32), nullable=False),
        sa.Column("triggered_by", sa.String(length=36), nullable=True),
        sa.Column(
            "metadata",
            postgresql.JSONB(astext_type=sa.Text(), none_as_null=True),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "event_type IN ('CREATED', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED')",
            name="ck_order_events_type",
        ),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_order_events_order_created_at",
        "order_events",
        ["order_id", "created_at"],
    )
    op.create_index(
        "ix_order_events_type_created_at",
        "order_events",
        ["event_type", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_order_events_type_created_at", table_name="order_events")
    op.drop_index("ix_order_events_order_created_at", table_name="order_events")
    op.drop_table("order_events")
    op.drop_index("ix_order_items_product_id", table_name="order_items")
    op.drop_index("ix_order_items_order_id", table_name="order_items")
    op.drop_table("order_items")
    op.drop_index("ix_orders_tenant_status_created_at", table_name="orders")
    op.drop_index("ix_orders_user_status_created_at", table_name="orders")
    op.drop_table("orders")

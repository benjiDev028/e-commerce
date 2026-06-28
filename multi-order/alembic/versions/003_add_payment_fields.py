"""add payment fields to orders

Revision ID: 003_add_payment_fields
Revises: 002_order_item_options
Create Date: 2026-06-27
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "003_add_payment_fields"
down_revision = "002_order_item_options"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("orders", sa.Column("payment_method", JSONB(none_as_null=True), nullable=True))
    op.add_column(
        "orders",
        sa.Column(
            "payment_timing",
            sa.String(length=20),
            nullable=False,
            server_default="PAY_ON_DELIVERY",
        ),
    )
    op.add_column(
        "orders",
        sa.Column(
            "payment_status",
            sa.String(length=16),
            nullable=False,
            server_default="UNPAID",
        ),
    )
    op.create_check_constraint(
        "ck_orders_payment_timing",
        "orders",
        "payment_timing IN ('PAY_NOW','PAY_ON_DELIVERY')",
    )
    op.create_check_constraint(
        "ck_orders_payment_status",
        "orders",
        "payment_status IN ('UNPAID','PENDING','PAID','FAILED','EXPIRED')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_orders_payment_status", "orders", type_="check")
    op.drop_constraint("ck_orders_payment_timing", "orders", type_="check")
    op.drop_column("orders", "payment_status")
    op.drop_column("orders", "payment_timing")
    op.drop_column("orders", "payment_method")

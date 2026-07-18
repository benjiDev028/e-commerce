"""add order_code to orders

Revision ID: 004_add_order_code
Revises: 003_add_payment_fields
Create Date: 2026-07-18
"""
from alembic import op
import sqlalchemy as sa


revision = "004_add_order_code"
down_revision = "003_add_payment_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Add nullable first to allow backfill
    op.add_column("orders", sa.Column("order_code", sa.String(8), nullable=True))

    # Backfill existing rows from UUID (strip dashes, take first 8 chars, uppercase)
    op.execute(
        "UPDATE orders SET order_code = upper(substring(replace(id, '-', ''), 1, 8))"
        " WHERE order_code IS NULL"
    )

    # Make NOT NULL
    op.alter_column("orders", "order_code", nullable=False)

    # Create unique index
    op.create_index("ix_orders_order_code", "orders", ["order_code"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_orders_order_code", "orders")
    op.drop_column("orders", "order_code")

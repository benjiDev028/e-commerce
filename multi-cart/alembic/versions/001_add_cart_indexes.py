"""add indexes for cart lookup paths

Revision ID: 001_add_cart_indexes
Revises: 000_initial_cart_tables
Create Date: 2026-05-17 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "001_add_cart_indexes"
down_revision = "000_initial_cart_tables"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "uq_carts_active_user",
        "carts",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("status = 'ACTIVE' AND user_id IS NOT NULL"),
    )
    op.create_index(
        "ix_carts_status_updated_at",
        "carts",
        ["status", "updated_at"],
        unique=False,
    )
    op.create_index(
        "ix_cart_items_cart_id",
        "cart_items",
        ["cart_id"],
        unique=False,
    )
    op.create_index(
        "ix_cart_items_cart_product",
        "cart_items",
        ["cart_id", "tenant_id", "product_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_cart_items_cart_product", table_name="cart_items")
    op.drop_index("ix_cart_items_cart_id", table_name="cart_items")
    op.drop_index("ix_carts_status_updated_at", table_name="carts")
    op.drop_index("uq_carts_active_user", table_name="carts")

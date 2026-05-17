"""add cart item uniqueness and tenant id integer

Revision ID: 002_cart_item_product_unique
Revises: 001_add_cart_indexes
Create Date: 2026-05-17 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "002_cart_item_product_unique"
down_revision = "001_add_cart_indexes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "cart_items",
        "tenant_id",
        existing_type=sa.String(length=36),
        type_=sa.Integer(),
        existing_nullable=False,
        postgresql_using="tenant_id::integer",
    )
    op.create_unique_constraint(
        "uq_cart_items_cart_product",
        "cart_items",
        ["cart_id", "product_id"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_cart_items_cart_product", "cart_items", type_="unique")
    op.alter_column(
        "cart_items",
        "tenant_id",
        existing_type=sa.Integer(),
        type_=sa.String(length=36),
        existing_nullable=False,
    )

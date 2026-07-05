"""add selected product options to cart items

Revision ID: 004_cart_item_options
Revises: 003_add_image_snapshot
Create Date: 2026-06-09
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "004_cart_item_options"
down_revision = "003_add_image_snapshot"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("cart_items", sa.Column("variant_id", sa.String(length=36), nullable=True))
    op.add_column("cart_items", sa.Column("selected_attributes", JSONB(), nullable=True))
    op.add_column(
        "cart_items",
        sa.Column(
            "option_signature",
            sa.String(length=255),
            nullable=False,
            server_default="",
        ),
    )
    op.drop_constraint("uq_cart_items_cart_product", "cart_items", type_="unique")
    op.create_unique_constraint(
        "uq_cart_items_cart_product_options",
        "cart_items",
        ["cart_id", "product_id", "option_signature"],
    )
    op.alter_column("cart_items", "option_signature", server_default=None)


def downgrade() -> None:
    op.drop_constraint("uq_cart_items_cart_product_options", "cart_items", type_="unique")
    op.create_unique_constraint(
        "uq_cart_items_cart_product",
        "cart_items",
        ["cart_id", "product_id"],
    )
    op.drop_column("cart_items", "option_signature")
    op.drop_column("cart_items", "selected_attributes")
    op.drop_column("cart_items", "variant_id")

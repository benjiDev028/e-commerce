"""add image_snapshot to cart_items

Revision ID: 003_add_image_snapshot
Revises: 002_cart_item_product_unique
Create Date: 2026-05-18 00:00:00.000000

"""
from alembic import op
import sqlalchemy as sa


revision = "003_add_image_snapshot"
down_revision = "002_cart_item_product_unique"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "cart_items",
        sa.Column("image_snapshot", sa.String(length=512), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("cart_items", "image_snapshot")

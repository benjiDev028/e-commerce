"""add selected product options to order items

Revision ID: 002_order_item_options
Revises: 001_add_snapshots
Create Date: 2026-06-09
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "002_order_item_options"
down_revision = "001_add_snapshots"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "order_items",
        "title_snapshot",
        existing_type=sa.String(length=200),
        type_=sa.String(length=255),
        existing_nullable=False,
    )
    op.add_column("order_items", sa.Column("variant_id", sa.String(length=36), nullable=True))
    op.add_column("order_items", sa.Column("selected_attributes", JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("order_items", "selected_attributes")
    op.drop_column("order_items", "variant_id")
    op.alter_column(
        "order_items",
        "title_snapshot",
        existing_type=sa.String(length=255),
        type_=sa.String(length=200),
        existing_nullable=False,
    )

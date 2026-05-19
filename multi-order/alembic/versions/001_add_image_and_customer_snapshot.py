"""add image_snapshot to order_items and customer_snapshot to orders

Revision ID: 001_add_snapshots
Revises: 000_initial_order_tables
Create Date: 2026-05-18
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "001_add_snapshots"
down_revision = "000_initial_order_tables"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("order_items", sa.Column("image_snapshot", sa.String(length=512), nullable=True))
    op.add_column("orders", sa.Column("customer_snapshot", JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("order_items", "image_snapshot")
    op.drop_column("orders", "customer_snapshot")

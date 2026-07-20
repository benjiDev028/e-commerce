"""add order_code to payments

Revision ID: 002_add_order_code_to_payments
Revises: 001_add_payment_link_fields
Create Date: 2026-07-19
"""
from alembic import op
import sqlalchemy as sa

revision = "002_add_order_code_to_payments"
down_revision = "001_add_payment_link_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("payments", sa.Column("order_code", sa.String(8), nullable=True))


def downgrade() -> None:
    op.drop_column("payments", "order_code")

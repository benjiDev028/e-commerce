"""add payment link fields

Revision ID: 001_add_payment_link_fields
Revises: 000_initial_payment_tables
Create Date: 2026-07-18
"""
from alembic import op
import sqlalchemy as sa


revision = "001_add_payment_link_fields"
down_revision = "000_initial_payment_tables"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "payments",
        sa.Column("payment_link_token", sa.String(64), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("payment_link_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("payment_link_accessed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_payments_payment_link_token",
        "payments",
        ["payment_link_token"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_payments_payment_link_token", table_name="payments")
    op.drop_column("payments", "payment_link_accessed_at")
    op.drop_column("payments", "payment_link_expires_at")
    op.drop_column("payments", "payment_link_token")

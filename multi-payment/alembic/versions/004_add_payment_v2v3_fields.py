"""add payment v2/v3 fields: transaction_reference, payment_page_url, raw_request, raw_response

Revision ID: 004_add_payment_v2v3_fields
Revises: 003_add_finance_tables
Create Date: 2026-09-06
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision = "004_add_payment_v2v3_fields"
down_revision = "003_add_finance_tables"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "payments",
        sa.Column("transaction_reference", sa.String(128), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("payment_page_url", sa.Text, nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("raw_request", JSONB(none_as_null=True), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column("raw_response", JSONB(none_as_null=True), nullable=True),
    )
    op.create_index(
        "ix_payments_transaction_reference",
        "payments",
        ["transaction_reference"],
    )


def downgrade() -> None:
    op.drop_index("ix_payments_transaction_reference", table_name="payments")
    op.drop_column("payments", "raw_response")
    op.drop_column("payments", "raw_request")
    op.drop_column("payments", "payment_page_url")
    op.drop_column("payments", "transaction_reference")
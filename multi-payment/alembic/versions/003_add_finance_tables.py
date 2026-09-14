"""add finance tables: platform_transactions, tenant_balances, payout_requests

Revision ID: 003_add_finance_tables
Revises: 002_add_order_code_to_payments
Create Date: 2026-07-25
"""
from alembic import op
import sqlalchemy as sa

revision = "003_add_finance_tables"
down_revision = "002_add_order_code_to_payments"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "platform_transactions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("payment_id", sa.String(36), nullable=False),
        sa.Column("order_id", sa.String(36), nullable=False),
        sa.Column("tenant_id", sa.BigInteger, nullable=False),
        sa.Column("gross_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="USD"),
        sa.Column("platform_fee_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("platform_fee_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("maishapay_fee_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("maishapay_fee_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("platform_net_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("tenant_net_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="available"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("settled_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_pt_tenant_id", "platform_transactions", ["tenant_id"])
    # Unique (fix #4) : garantit qu'un payment.completed ne produit qu'une tx.
    op.create_index("ix_pt_payment_id", "platform_transactions", ["payment_id"], unique=True)
    op.create_index("ix_pt_status_created", "platform_transactions", ["status", "created_at"])

    op.create_table(
        "tenant_balances",
        sa.Column("id", sa.BigInteger, primary_key=True, autoincrement=True),
        sa.Column("tenant_id", sa.BigInteger, nullable=False, unique=True),
        sa.Column("available_amount", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("total_earned", sa.Numeric(12, 2), nullable=False, server_default="0"),
        sa.Column("currency", sa.String(3), nullable=False, server_default="USD"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_tb_tenant_id", "tenant_balances", ["tenant_id"], unique=True)

    op.create_table(
        "payout_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("tenant_id", sa.BigInteger, nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False, server_default="USD"),
        sa.Column("status", sa.String(16), nullable=False, server_default="pending"),
        sa.Column("phone_number", sa.String(20), nullable=True),
        sa.Column("provider", sa.String(32), nullable=False, server_default="maishapay"),
        sa.Column("provider_reference", sa.String(255), nullable=True),
        sa.Column("admin_notes", sa.String(512), nullable=True),
        sa.Column("processed_by", sa.String(36), nullable=True),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_pr_tenant_id", "payout_requests", ["tenant_id"])
    op.create_index("ix_pr_status", "payout_requests", ["status"])


def downgrade() -> None:
    op.drop_table("payout_requests")
    op.drop_table("tenant_balances")
    op.drop_table("platform_transactions")

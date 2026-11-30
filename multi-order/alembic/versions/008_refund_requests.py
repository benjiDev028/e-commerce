"""demandes de remboursement + statuts de paiement remboursés

Revision ID: 008_refund_requests
Revises: 007_add_invoices
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB

revision = "008_refund_requests"
down_revision = "007_add_invoices"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "refund_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("order_id", sa.String(36), sa.ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False, unique=True),
        sa.Column("tenant_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.String(36), nullable=True),
        sa.Column("source", sa.String(16), nullable=False, server_default="customer"),
        sa.Column("reason", sa.String(32), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("photos", JSONB(), nullable=False, server_default="[]"),
        sa.Column("order_total", sa.Numeric(12, 2), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("payment_mode", sa.String(16), nullable=False, server_default="online"),
        sa.Column("status", sa.String(16), nullable=False, server_default="PENDING"),
        sa.Column("amount_approved", sa.Numeric(12, 2), nullable=True),
        sa.Column("admin_note", sa.Text(), nullable=True),
        sa.Column("seller_comment", sa.Text(), nullable=True),
        sa.Column("refund_reference", sa.String(255), nullable=True),
        sa.Column("decided_by", sa.String(36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('PENDING','APPROVED','REJECTED','COMPLETED')", name="ck_refund_requests_status"),
        sa.CheckConstraint("source IN ('customer','system')", name="ck_refund_requests_source"),
        sa.CheckConstraint("amount_approved IS NULL OR amount_approved > 0", name="ck_refund_requests_amount_positive"),
    )
    op.create_index("ix_refund_requests_status_created_at", "refund_requests", ["status", "created_at"])
    op.create_index("ix_refund_requests_tenant_created_at", "refund_requests", ["tenant_id", "created_at"])

    op.drop_constraint("ck_orders_payment_status", "orders", type_="check")
    op.create_check_constraint(
        "ck_orders_payment_status", "orders",
        "payment_status IN ('UNPAID','PENDING','PAID','FAILED','EXPIRED','REFUNDED','PART_REFUNDED')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_orders_payment_status", "orders", type_="check")
    op.create_check_constraint(
        "ck_orders_payment_status", "orders",
        "payment_status IN ('UNPAID','PENDING','PAID','FAILED','EXPIRED')",
    )
    op.drop_index("ix_refund_requests_tenant_created_at", "refund_requests")
    op.drop_index("ix_refund_requests_status_created_at", "refund_requests")
    op.drop_table("refund_requests")

"""factures : numéro séquentiel unique par commande payée

Revision ID: 007_add_invoices
Revises: 006_add_idempotency_key
Create Date: 2026-10-04
"""
from alembic import op
import sqlalchemy as sa

revision = "007_add_invoices"
down_revision = "006_add_idempotency_key"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Séquence dédiée : numéros sans trou ni doublon, même entre plusieurs workers.
    op.execute("CREATE SEQUENCE IF NOT EXISTS invoice_number_seq START 1")
    op.create_table(
        "invoices",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("order_id", sa.String(36), sa.ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False, unique=True),
        sa.Column("number", sa.String(32), nullable=False, unique=True),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table("invoices")
    op.execute("DROP SEQUENCE IF EXISTS invoice_number_seq")

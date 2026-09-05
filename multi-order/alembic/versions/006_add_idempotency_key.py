"""add idempotency_key to orders

Revision ID: 006_add_idempotency_key
Revises: 005_add_expiry_index
Create Date: 2026-09-05
"""
from alembic import op
import sqlalchemy as sa


revision = "006_add_idempotency_key"
down_revision = "005_add_expiry_index"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Idempotency du checkout (F5) : multi-cart envoie X-Idempotency-Key
    # (format "{cart_id}-{tenant_id}"). Un retry retrouve la commande existante.
    op.add_column("orders", sa.Column("idempotency_key", sa.String(128), nullable=True))
    op.create_index(
        "ix_orders_idempotency_key",
        "orders",
        ["idempotency_key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_orders_idempotency_key", table_name="orders")
    op.drop_column("orders", "idempotency_key")
"""add index for order expiry sweep

Revision ID: 005_add_expiry_index
Revises: 004_add_order_code
Create Date: 2026-09-04
"""
from alembic import op


revision = "005_add_expiry_index"
down_revision = "004_add_order_code"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Le worker d'expiration (order_expiry_worker) scanne régulièrement :
    #   status=PENDING AND payment_timing=PAY_NOW AND payment_status IN (UNPAID,PENDING)
    #   AND created_at < seuil
    # Sans index, c'est un seq scan sur toutes les commandes à chaque sweep.
    op.create_index(
        "ix_orders_expiry_sweep",
        "orders",
        ["status", "payment_timing", "payment_status", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_orders_expiry_sweep", table_name="orders")
"""Événement PAID : paiement reçu, la boutique doit encore confirmer la commande

Revision ID: 009_order_event_paid
Revises: 008_refund_requests
Create Date: 2026-11-16
"""
from alembic import op

revision = "009_order_event_paid"
down_revision = "008_refund_requests"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_order_events_type", "order_events", type_="check")
    op.create_check_constraint(
        "ck_order_events_type",
        "order_events",
        "event_type IN ('CREATED', 'PAID', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED')",
    )


def downgrade() -> None:
    op.execute("DELETE FROM order_events WHERE event_type = 'PAID'")
    op.drop_constraint("ck_order_events_type", "order_events", type_="check")
    op.create_check_constraint(
        "ck_order_events_type",
        "order_events",
        "event_type IN ('CREATED', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED')",
    )

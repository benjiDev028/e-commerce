"""frais client : prix vendeur et détail des frais figés sur la commande

Revision ID: 010_client_fees
Revises: 009_order_event_paid
Create Date: 2026-11-21
"""
from alembic import op
import sqlalchemy as sa

revision = "010_client_fees"
down_revision = "009_order_event_paid"
branch_labels = None
depends_on = None

_ORDER_COLUMNS = [
    ("seller_subtotal", sa.Numeric(12, 2)),
    ("service_fee_amount", sa.Numeric(12, 2)),
    ("maishapay_fee_amount", sa.Numeric(12, 2)),
    ("zariha_fee_amount", sa.Numeric(12, 2)),
    ("maishapay_fee_pct", sa.Numeric(5, 2)),
    ("zariha_fee_pct", sa.Numeric(5, 2)),
    ("fee_schedule_id", sa.Integer()),
]


def upgrade() -> None:
    # NULL = commande antérieure aux frais client (prix = prix vendeur, aucun frais).
    for name, type_ in _ORDER_COLUMNS:
        op.add_column("orders", sa.Column(name, type_, nullable=True))
    op.add_column("order_items", sa.Column("seller_unit_price", sa.Numeric(12, 2), nullable=True))


def downgrade() -> None:
    op.drop_column("order_items", "seller_unit_price")
    for name, _ in reversed(_ORDER_COLUMNS):
        op.drop_column("orders", name)

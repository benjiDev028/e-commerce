"""remboursements : part de la boutique réduite sur la transaction

Revision ID: 009_transaction_refunds
Revises: 008_payment_method_undecided
Create Date: 2026-11-13
"""
from alembic import op
import sqlalchemy as sa

revision = "009_transaction_refunds"
down_revision = "008_payment_method_undecided"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # refunded_amount : montant rendu au client (NULL = aucun remboursement appliqué)
    # refund_cut      : part retirée à la boutique (proportionnelle au remboursement)
    op.add_column("platform_transactions", sa.Column("refunded_amount", sa.Numeric(12, 2), nullable=True))
    op.add_column("platform_transactions", sa.Column("refund_cut", sa.Numeric(12, 2), nullable=False, server_default="0"))


def downgrade() -> None:
    op.drop_column("platform_transactions", "refund_cut")
    op.drop_column("platform_transactions", "refunded_amount")

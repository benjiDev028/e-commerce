"""paiement à la livraison : mode choisi au moment de payer (UNDECIDED)

Revision ID: 008_payment_method_undecided
Revises: 007_finance_escrow
Create Date: 2026-10-11
"""
from alembic import op

revision = "008_payment_method_undecided"
down_revision = "007_finance_escrow"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint("ck_payments_payment_method", "payments", type_="check")
    op.create_check_constraint(
        "ck_payments_payment_method", "payments",
        "payment_method IN ('MOBILE_MONEY','CARD','UNDECIDED')",
    )


def downgrade() -> None:
    op.drop_constraint("ck_payments_payment_method", "payments", type_="check")
    op.create_check_constraint(
        "ck_payments_payment_method", "payments",
        "payment_method IN ('MOBILE_MONEY','CARD')",
    )

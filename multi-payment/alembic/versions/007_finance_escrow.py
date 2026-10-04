"""fonds bloqués jusqu'à livraison, commissions dues (paiement à la livraison), réglages

Revision ID: 007_finance_escrow
Revises: 006_add_platform_settings
Create Date: 2026-10-04
"""
from alembic import op
import sqlalchemy as sa

revision = "007_finance_escrow"
down_revision = "006_add_platform_settings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Réglages admin : délai de blocage après livraison, minimum de retrait.
    op.add_column("platform_settings", sa.Column("payout_hold_days", sa.Integer(), nullable=False, server_default="7"))
    op.add_column("platform_settings", sa.Column("min_payout_amount", sa.Numeric(12, 2), nullable=False, server_default="10"))

    # Solde : montant bloqué (payé, pas encore livré + délai) et commissions dues
    # sur les commandes encaissées en espèces par la boutique.
    op.add_column("tenant_balances", sa.Column("pending_amount", sa.Numeric(12, 2), nullable=False, server_default="0"))
    op.add_column("tenant_balances", sa.Column("commission_due", sa.Numeric(12, 2), nullable=False, server_default="0"))

    # Transaction : mode d'encaissement et date de déblocage.
    op.add_column("platform_transactions", sa.Column("collection", sa.String(16), nullable=False, server_default="online"))
    op.add_column("platform_transactions", sa.Column("release_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index("ix_pt_status_release", "platform_transactions", ["status", "release_at"])


def downgrade() -> None:
    op.drop_index("ix_pt_status_release", table_name="platform_transactions")
    op.drop_column("platform_transactions", "release_at")
    op.drop_column("platform_transactions", "collection")
    op.drop_column("tenant_balances", "commission_due")
    op.drop_column("tenant_balances", "pending_amount")
    op.drop_column("platform_settings", "min_payout_amount")
    op.drop_column("platform_settings", "payout_hold_days")

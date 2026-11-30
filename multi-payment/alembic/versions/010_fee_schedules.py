"""frais client : grille versionnée des taux + détail des frais sur chaque transaction

Revision ID: 010_fee_schedules
Revises: 009_transaction_refunds
Create Date: 2026-11-21
"""
from alembic import op
import sqlalchemy as sa

revision = "010_fee_schedules"
down_revision = "009_transaction_refunds"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "fee_schedules",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("maishapay_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("zariha_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("effective_from", sa.DateTime(timezone=True), nullable=False),
        sa.Column("note", sa.String(255), nullable=True),
        sa.Column("created_by", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_fee_schedules_effective_from", "fee_schedules", ["effective_from"])
    # Grille de départ (décision du 2026-11-21) : MaishaPay 3,5 %, Zariha 0 %.
    op.execute(
        "INSERT INTO fee_schedules (maishapay_pct, zariha_pct, effective_from, note, created_by) "
        "VALUES (3.50, 0.00, now(), 'Grille initiale (frais à la charge du client)', 'migration')"
    )

    # Détail figé des frais client sur la transaction (NULL = paiement de l'ancien modèle,
    # où la boutique payait commission + frais MaishaPay sur le montant encaissé).
    op.add_column("platform_transactions", sa.Column("seller_amount", sa.Numeric(12, 2), nullable=True))
    op.add_column("platform_transactions", sa.Column("zariha_fee_pct", sa.Numeric(5, 2), nullable=True))
    op.add_column("platform_transactions", sa.Column("zariha_fee_amount", sa.Numeric(12, 2), nullable=True))


def downgrade() -> None:
    op.drop_column("platform_transactions", "zariha_fee_amount")
    op.drop_column("platform_transactions", "zariha_fee_pct")
    op.drop_column("platform_transactions", "seller_amount")
    op.drop_index("ix_fee_schedules_effective_from", table_name="fee_schedules")
    op.drop_table("fee_schedules")

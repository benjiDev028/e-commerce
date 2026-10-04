"""add platform_settings: taux de commission modifiables depuis le dashboard admin

Revision ID: 006_add_platform_settings
Revises: 005_add_unique_pending_payout
Create Date: 2026-10-04
"""
from alembic import op
import sqlalchemy as sa

revision = "006_add_platform_settings"
down_revision = "005_add_unique_pending_payout"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "platform_settings",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("platform_commission_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("maishapay_fee_pct", sa.Numeric(5, 2), nullable=False),
        sa.Column("updated_by", sa.String(64), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    # Ligne unique, initialisée aux taux par défaut (8 % / 3 %).
    op.execute(
        "INSERT INTO platform_settings (id, platform_commission_pct, maishapay_fee_pct) VALUES (1, 8.00, 3.00)"
    )


def downgrade() -> None:
    op.drop_table("platform_settings")

"""add partial unique index: un seul payout pending par tenant (fix LOW TOCTOU)

Revision ID: 005_add_unique_pending_payout
Revises: 004_add_payment_v2v3_fields
Create Date: 2026-09-13
"""
from alembic import op
import sqlalchemy as sa

revision = "005_add_unique_pending_payout"
down_revision = "004_add_payment_v2v3_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Un seul payout "pending" par tenant : ferme la fenêtre TOCTOU entre le
    # check `list_payouts(status="pending")` et la création concurrente
    # (fix LOW). Avant, deux POST /v1/finances/me/payouts parallèles du même
    # owner voyaient tous deux "pas de pending" et créaient 2 demandes.
    op.create_index(
        "ix_pr_tenant_pending_unique",
        "payout_requests",
        ["tenant_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )


def downgrade() -> None:
    op.drop_index("ix_pr_tenant_pending_unique", table_name="payout_requests")
"""Devise CDF (franc congolais) — payable par Mobile Money

Revision ID: b8d4e2f6a1c3
Revises: a7c3e9d1f2b4
Create Date: 2026-10-09
"""
from typing import Sequence, Union

from alembic import op

revision: str = 'b8d4e2f6a1c3'
down_revision: Union[str, Sequence[str], None] = 'a7c3e9d1f2b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE currency ADD VALUE IF NOT EXISTS 'CDF'")


def downgrade() -> None:
    # Postgres ne sait pas retirer une valeur d'un type énuméré : on la garde.
    pass

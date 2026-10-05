"""catégories : guide des tailles

Revision ID: a7c3e9d1f2b4
Revises: f1a2b3c4d5e6
Create Date: 2026-10-05 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


revision: str = 'a7c3e9d1f2b4'
down_revision: Union[str, Sequence[str], None] = 'f1a2b3c4d5e6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # {"unit": "cm", "columns": [...], "rows": [[...]], "notes": "..."} ; NULL = pas de guide
    op.add_column("categories", sa.Column("size_guide", JSONB(), nullable=True))


def downgrade() -> None:
    op.drop_column("categories", "size_guide")

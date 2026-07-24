"""add tenant category

Revision ID: b1d4e9f3a2c5
Revises: a3f1c9e2b847
Create Date: 2026-07-24 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b1d4e9f3a2c5'
down_revision: Union[str, Sequence[str], None] = 'a3f1c9e2b847'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('tenants', sa.Column('category', sa.String(100), nullable=True))


def downgrade() -> None:
    op.drop_column('tenants', 'category')

"""add tenant images

Revision ID: a3f1c9e2b847
Revises: 182c7230f877
Create Date: 2026-07-05 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a3f1c9e2b847'
down_revision: Union[str, Sequence[str], None] = '182c7230f877'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('tenants', sa.Column('logo_url', sa.String(512), nullable=True))
    op.add_column('tenants', sa.Column('banner_url', sa.String(512), nullable=True))


def downgrade() -> None:
    op.drop_column('tenants', 'banner_url')
    op.drop_column('tenants', 'logo_url')

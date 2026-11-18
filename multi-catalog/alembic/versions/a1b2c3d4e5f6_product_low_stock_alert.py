"""seuil de stock bas + anti-spam des alertes email boutiquaire

Revision ID: a1b2c3d4e5f6
Revises: e7b3c9d1a2f4
Create Date: 2026-11-18 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = 'e7b3c9d1a2f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('products', sa.Column('low_stock_threshold', sa.Integer(), nullable=True))
    op.add_column(
        'products',
        sa.Column('low_stock_alert_sent', sa.Boolean(), nullable=False, server_default=sa.text('false')),
    )
    op.add_column(
        'products',
        sa.Column('out_of_stock_alert_sent', sa.Boolean(), nullable=False, server_default=sa.text('false')),
    )


def downgrade() -> None:
    op.drop_column('products', 'out_of_stock_alert_sent')
    op.drop_column('products', 'low_stock_alert_sent')
    op.drop_column('products', 'low_stock_threshold')

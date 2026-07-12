"""add variant stock check constraint

Revision ID: e4a9f1c2b7d8
Revises: d7f2a1b3c8e5
Create Date: 2026-07-11 00:00:00.000000
"""
from typing import Sequence, Union
from alembic import op

revision: str = 'e4a9f1c2b7d8'
down_revision: Union[str, Sequence[str], None] = 'd7f2a1b3c8e5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_check_constraint(
        'ck_product_variants_stock_positive',
        'product_variants',
        'stock >= 0',
    )


def downgrade() -> None:
    op.drop_constraint(
        'ck_product_variants_stock_positive',
        'product_variants',
        type_='check',
    )

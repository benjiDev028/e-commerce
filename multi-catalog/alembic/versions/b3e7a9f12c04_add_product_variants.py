"""add product variants

Revision ID: b3e7a9f12c04
Revises: 2b951552db06
Create Date: 2026-04-19 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'b3e7a9f12c04'
down_revision: Union[str, Sequence[str], None] = '2b951552db06'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Colonne attributes sur products
    op.add_column(
        'products',
        sa.Column('attributes', postgresql.JSONB(), nullable=True),
    )

    # Table product_variants
    op.create_table(
        'product_variants',
        sa.Column(
            'id',
            sa.UUID(),
            server_default=sa.text('gen_random_uuid()'),
            nullable=False,
        ),
        sa.Column('product_id', sa.UUID(), nullable=False),
        sa.Column('attrs', postgresql.JSONB(), nullable=False),
        sa.Column('stock', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('price', sa.Numeric(precision=12, scale=2), nullable=True),
        sa.ForeignKeyConstraint(
            ['product_id'],
            ['products.id'],
            ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'ix_product_variants_product_id',
        'product_variants',
        ['product_id'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index('ix_product_variants_product_id', table_name='product_variants')
    op.drop_table('product_variants')
    op.drop_column('products', 'attributes')

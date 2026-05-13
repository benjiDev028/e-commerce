"""add category_attributes

Revision ID: c5f1d8e23a90
Revises: b3e7a9f12c04
Create Date: 2026-04-19 01:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'c5f1d8e23a90'
down_revision: Union[str, Sequence[str], None] = 'b3e7a9f12c04'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'category_attributes',
        sa.Column('id', sa.UUID(), server_default=sa.text('gen_random_uuid()'), nullable=False),
        sa.Column('category_id', sa.UUID(), nullable=False),
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('type', sa.String(length=20), nullable=False),
        sa.Column('values', postgresql.JSONB(), nullable=False),
        sa.Column('position', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.ForeignKeyConstraint(['category_id'], ['categories.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        'ix_category_attributes_category_id',
        'category_attributes',
        ['category_id'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index('ix_category_attributes_category_id', table_name='category_attributes')
    op.drop_table('category_attributes')

"""Compteur de ventes produit (tri « Populaires », badge « Top vente »)

Revision ID: c9e5f3a7b2d4
Revises: b8d4e2f6a1c3
Create Date: 2026-10-11
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'c9e5f3a7b2d4'
down_revision: Union[str, Sequence[str], None] = 'b8d4e2f6a1c3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "products",
        sa.Column("sold_count", sa.Integer(), nullable=False, server_default=sa.text("0")),
    )
    op.create_index("ix_products_sold_count", "products", ["sold_count"])


def downgrade() -> None:
    op.drop_index("ix_products_sold_count", table_name="products")
    op.drop_column("products", "sold_count")

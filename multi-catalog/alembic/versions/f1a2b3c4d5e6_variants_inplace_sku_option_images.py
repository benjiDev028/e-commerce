"""variantes : désactivation au lieu de suppression, SKU ; photos par valeur d'option

Revision ID: f1a2b3c4d5e6
Revises: e4a9f1c2b7d8
Create Date: 2026-10-05 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f1a2b3c4d5e6'
down_revision: Union[str, Sequence[str], None] = 'e4a9f1c2b7d8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Une variante retirée d'un produit est désactivée, jamais supprimée :
    # paniers et commandes la référencent par son id.
    op.add_column("product_variants", sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("product_variants", sa.Column("sku", sa.String(64), nullable=True))
    # Photo rattachée à une valeur d'option (ex. la couleur « Rose ») ; NULL = photo commune.
    op.add_column("products_images", sa.Column("option_value", sa.String(100), nullable=True))


def downgrade() -> None:
    op.drop_column("products_images", "option_value")
    op.drop_column("product_variants", "sku")
    op.drop_column("product_variants", "is_active")

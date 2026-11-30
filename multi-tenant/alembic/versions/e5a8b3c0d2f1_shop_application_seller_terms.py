"""acceptation des conditions vendeur à la demande de boutique (traçabilité légale)

Revision ID: e5a8b3c0d2f1
Revises: d4f7a2b9c1e3
Create Date: 2026-11-18 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = 'e5a8b3c0d2f1'
down_revision: Union[str, Sequence[str], None] = 'd4f7a2b9c1e3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'shop_applications',
        sa.Column('seller_terms_accepted_at', sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column('shop_applications', 'seller_terms_accepted_at')

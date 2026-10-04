"""shop_applications : pièce d'identité, RCCM, vérification admin

Revision ID: d4f7a2b9c1e3
Revises: c2e8f1a4d6b9
Create Date: 2026-10-04 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'd4f7a2b9c1e3'
down_revision: Union[str, Sequence[str], None] = 'c2e8f1a4d6b9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Nullable : les candidatures existantes n'ont pas de pièce. Le schéma
    # d'entrée les rend obligatoires pour toute nouvelle candidature.
    op.add_column("shop_applications", sa.Column("id_document_type", sa.String(32), nullable=True))
    # Clés relatives dans PRIVATE_UPLOAD_DIR, jamais des URLs publiques.
    op.add_column("shop_applications", sa.Column("id_document_front", sa.String(255), nullable=True))
    op.add_column("shop_applications", sa.Column("id_document_back", sa.String(255), nullable=True))
    op.add_column("shop_applications", sa.Column("rccm_number", sa.String(64), nullable=True))
    op.add_column(
        "shop_applications",
        sa.Column("identity_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
    )


def downgrade() -> None:
    op.drop_column("shop_applications", "identity_verified")
    op.drop_column("shop_applications", "rccm_number")
    op.drop_column("shop_applications", "id_document_back")
    op.drop_column("shop_applications", "id_document_front")
    op.drop_column("shop_applications", "id_document_type")

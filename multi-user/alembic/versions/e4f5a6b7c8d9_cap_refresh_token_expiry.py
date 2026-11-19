"""ramène les refresh tokens déjà émis à 7 jours maximum

Les durées étaient lues en minutes au lieu de secondes : les refresh tokens
émis avant ce correctif expiraient dans ~420 jours. Personne n'est déconnecté,
la session expire simplement au plus tard 7 jours après cette migration.

Revision ID: e4f5a6b7c8d9
Revises: d2e3f4a5b6c7
Create Date: 2026-11-18 00:00:00.000000
"""
from typing import Sequence, Union

from alembic import op

revision: str = 'e4f5a6b7c8d9'
down_revision: Union[str, Sequence[str], None] = 'd2e3f4a5b6c7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "UPDATE refresh_tokens SET expires_at = now() + interval '7 days' "
        "WHERE expires_at > now() + interval '7 days'"
    )


def downgrade() -> None:
    pass  # durées d'origine non conservées (et erronées)

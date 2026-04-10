"""restore unique email constraint

Revision ID: c9d2e3f4a5b6
Revises: 1a2226a379cd
Create Date: 2026-04-10 20:30:00.000000

"""
from typing import Sequence, Union
from alembic import op


revision: str = 'c9d2e3f4a5b6'
down_revision: Union[str, Sequence[str], None] = '1a2226a379cd'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Supprimer les doublons — garder le plus ancien par email
    op.execute("""
        DELETE FROM users
        WHERE id NOT IN (
            SELECT DISTINCT ON (email) id
            FROM users
            ORDER BY email, created_at ASC
        )
    """)

    # Restaurer l'index unique sur email
    op.drop_index('ix_users_email', table_name='users')
    op.create_index('ix_users_email', 'users', ['email'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_users_email', table_name='users')
    op.create_index('ix_users_email', 'users', ['email'], unique=False)

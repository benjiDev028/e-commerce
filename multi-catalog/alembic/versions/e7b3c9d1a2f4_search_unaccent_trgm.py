"""Recherche tolérante : accents ignorés (unaccent) et fautes de frappe (pg_trgm)

Revision ID: e7b3c9d1a2f4
Revises: d1f6a4b8c3e5
Create Date: 2026-11-15
"""
from typing import Sequence, Union

from alembic import op

revision: str = 'e7b3c9d1a2f4'
down_revision: Union[str, Sequence[str], None] = 'd1f6a4b8c3e5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
    # unaccent() n'est pas IMMUTABLE : enveloppe utilisable dans un index
    op.execute(
        "CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text "
        "LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS "
        "$$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$"
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_products_title_trgm "
        "ON products USING gin (f_unaccent(lower(title)) gin_trgm_ops)"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS ix_products_title_trgm")
    op.execute("DROP FUNCTION IF EXISTS f_unaccent(text)")

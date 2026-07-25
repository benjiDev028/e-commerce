"""shop_applications and tenant categories

Revision ID: c2e8f1a4d6b9
Revises: b1d4e9f3a2c5
Create Date: 2026-07-24 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy.dialects.postgresql import JSONB


# revision identifiers, used by Alembic.
revision: str = 'c2e8f1a4d6b9'
down_revision: Union[str, Sequence[str], None] = 'b1d4e9f3a2c5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Créer la table shop_applications
    op.create_table(
        "shop_applications",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True, nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False, index=True),
        sa.Column("shop_name", sa.String(128), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("categories", JSONB(), nullable=False),
        sa.Column(
            "business_type",
            sa.Enum("individual", "company", name="businesstype"),
            nullable=False,
        ),
        sa.Column("motivation", sa.Text(), nullable=False),
        sa.Column("phone", sa.String(20), nullable=True),
        sa.Column("website", sa.String(255), nullable=True),
        sa.Column(
            "status",
            sa.Enum("pending", "approved", "rejected", name="applicationstatus"),
            nullable=False,
            server_default="pending",
        ),
        sa.Column("admin_notes", sa.Text(), nullable=True),
        sa.Column("reviewed_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("tenant_id", sa.Integer(), sa.ForeignKey("tenants.id"), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    # 2. Ajouter colonne categories JSONB sur tenants
    op.add_column(
        "tenants",
        sa.Column("categories", JSONB(), nullable=True, server_default=sa.text("'[]'::jsonb")),
    )

    # 3. Migrer category → categories
    op.execute(
        """
        UPDATE tenants
        SET categories = CASE
            WHEN category IS NOT NULL AND category != ''
            THEN json_build_array(category)::jsonb
            ELSE '[]'::jsonb
        END
        """
    )

    # 4. Rendre categories NOT NULL maintenant que les données sont migrées
    op.alter_column("tenants", "categories", nullable=False)

    # 5. Supprimer l'ancienne colonne category
    op.drop_column("tenants", "category")


def downgrade() -> None:
    # Recréer category
    op.add_column(
        "tenants",
        sa.Column("category", sa.String(100), nullable=True),
    )

    # Restaurer category depuis le premier élément de categories
    op.execute(
        """
        UPDATE tenants
        SET category = CASE
            WHEN jsonb_array_length(categories) > 0
            THEN categories->>0
            ELSE NULL
        END
        """
    )

    op.drop_column("tenants", "categories")

    op.drop_table("shop_applications")

    op.execute("DROP TYPE IF EXISTS applicationstatus")
    op.execute("DROP TYPE IF EXISTS businesstype")

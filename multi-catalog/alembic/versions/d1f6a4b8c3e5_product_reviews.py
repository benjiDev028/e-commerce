"""Avis clients (acheteurs livrés) + note moyenne sur les produits

Revision ID: d1f6a4b8c3e5
Revises: c9e5f3a7b2d4
Create Date: 2026-10-11
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = 'd1f6a4b8c3e5'
down_revision: Union[str, Sequence[str], None] = 'c9e5f3a7b2d4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("products", sa.Column("rating_avg", sa.Numeric(3, 2), nullable=False, server_default=sa.text("0")))
    op.add_column("products", sa.Column("review_count", sa.Integer(), nullable=False, server_default=sa.text("0")))
    op.create_table(
        "product_reviews",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("product_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("products.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("author_name", sa.String(60), nullable=False),
        sa.Column("rating", sa.SmallInteger(), nullable=False),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("product_id", "user_id", name="uq_product_reviews_product_user"),
        sa.CheckConstraint("rating BETWEEN 1 AND 5", name="ck_product_reviews_rating"),
    )
    op.create_index("ix_product_reviews_product_visible", "product_reviews", ["product_id", "is_hidden", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_product_reviews_product_visible", table_name="product_reviews")
    op.drop_table("product_reviews")
    op.drop_column("products", "review_count")
    op.drop_column("products", "rating_avg")

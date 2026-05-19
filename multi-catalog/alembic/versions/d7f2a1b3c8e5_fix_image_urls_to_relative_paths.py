"""fix image urls to relative paths

Revision ID: d7f2a1b3c8e5
Revises: c5f1d8e23a90
Create Date: 2026-05-19 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'd7f2a1b3c8e5'
down_revision: Union[str, Sequence[str], None] = 'c5f1d8e23a90'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Convert any absolute URL (http(s)://hostname:port/uploads/...) to relative path (/uploads/...)
    op.execute("""
        UPDATE products_images
        SET url = REGEXP_REPLACE(url, '^https?://[^/]+(/uploads/.+)$', '\\1')
        WHERE url ~ '^https?://.+/uploads/'
    """)


def downgrade() -> None:
    # No safe downgrade — we don't know the original hostname
    pass

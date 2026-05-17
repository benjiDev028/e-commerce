"""Alembic environment configuration for multi-cart.

Handles both offline and online migrations with support for PostgreSQL.
Uses synchronous connection for migrations even though app uses async.
"""

from logging.config import fileConfig
import os

from sqlalchemy import engine_from_config, pool, text

from alembic import context

# Get config object
config = context.config

# Setup logging
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Import target metadata
from app.db.base import Base

target_metadata = Base.metadata


# =========================================================
# Get database URL (sync version for Alembic)
# =========================================================
def get_database_url():
    """Get database URL, converting async to sync for migrations."""
    db_url = os.environ.get("SYNC_DB_URL")
    if not db_url:
        db_url = os.environ.get("DATABASE_URL", "")
        # Convert async URL to sync URL for Alembic
        db_url = db_url.replace("postgresql+asyncpg://", "postgresql+psycopg://")
    return db_url


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.
    
    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    configuration = config.get_section(config.config_ini_section)
    configuration["sqlalchemy.url"] = get_database_url()

    connectable = engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata
        )

        with context.begin_transaction():
            context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    configuration = config.get_section(config.config_ini_section)
    configuration["sqlalchemy.url"] = get_database_url()

    connectable = engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.StaticPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()

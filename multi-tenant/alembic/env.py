<<<<<<< HEAD
import asyncio
from logging.config import fileConfig

from sqlalchemy.ext.asyncio import create_async_engine
=======
from logging.config import fileConfig

from sqlalchemy import engine_from_config
>>>>>>> 1393fee6 ([TENANT-000] initialisation du projet)
from sqlalchemy import pool

from alembic import context

<<<<<<< HEAD
from app.core.config import settings
from app.db.base import Base

# Import all models so Alembic can detect them automatically
import app.db.models
from app.db.models.tenant import Tenant  # noqa

# multi-user/alembic/env.py
from dotenv import load_dotenv
import os

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '../../.env.user.ci.example'))



# Alembic configuration object
config = context.config


# Configure Python logging
if config.config_file_name is not None:
    fileConfig(config.config_file_name)


# Database URL from application settings
DATABASE_URL = settings.DATABASE_URL

if not DATABASE_URL:
    raise ValueError("DATABASE_URL is not set")


# Inject DB URL into Alembic config
config.set_main_option("sqlalchemy.url", DATABASE_URL)

# Metadata for autogenerate
target_metadata = Base.metadata


# ---------------------------
# OFFLINE MIGRATIONS
# ---------------------------
def run_migrations_offline():
    """
    Run migrations without a live database connection.
    Used for generating SQL scripts.
    """

    context.configure(
        url=DATABASE_URL,
=======
# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
# This line sets up loggers basically.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# add your model's MetaData object here
# for 'autogenerate' support
# from myapp import mymodel
# target_metadata = mymodel.Base.metadata
target_metadata = None

# other values from the config, defined by the needs of env.py,
# can be acquired:
# my_important_option = config.get_main_option("my_important_option")
# ... etc.


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
>>>>>>> 1393fee6 ([TENANT-000] initialisation du projet)
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


<<<<<<< HEAD
# ---------------------------
# ONLINE MIGRATIONS (ASYNC)
# ---------------------------
async def run_migrations_online():
    """
    Run migrations with an async database connection.
    """

    connectable = create_async_engine(
        DATABASE_URL,
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:

        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def do_run_migrations(connection):
    """
    Configure Alembic migration context.
    """

    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        compare_server_default=True,
    )

    with context.begin_transaction():
        context.run_migrations()


# Run correct migration mode
if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
    
=======
def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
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
>>>>>>> 1393fee6 ([TENANT-000] initialisation du projet)

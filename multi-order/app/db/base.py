from sqlalchemy.orm import declarative_base

Base = declarative_base()

# Register models on Base.metadata for Alembic/autogenerate.
from app.db.models import invoice, order, order_event, order_item  # noqa: E402,F401

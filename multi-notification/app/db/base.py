from sqlalchemy.orm import declarative_base


Base = declarative_base()

# Register models on Base.metadata for Alembic/autogenerate.
from app.db.models import notification  # noqa: E402,F401

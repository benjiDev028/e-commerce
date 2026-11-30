# Import all models here so Alembic can detect them automatically
from app.db.models.category import Category  # noqa
from app.db.models.product import Product  # noqa
from app.db.models.product_image import ProductImage  # noqa
from app.db.models.moderation_log import ModerationLog  # noqa
from app.db.models.product_variant import ProductVariant  # noqa
from app.db.models.category_attribute import CategoryAttribute  # noqa
from app.db.models.product_review import ProductReview  # noqa

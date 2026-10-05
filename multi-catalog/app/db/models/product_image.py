from sqlalchemy import Column, Integer, String, Text, UniqueConstraint, ForeignKey, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


class ProductImage(Base):
    __tablename__ = "products_images"

    __table_args__ = (
        UniqueConstraint("product_id", "sort_order", name="uq_product_image_sort"),
    )

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    product_id = Column(
        UUID(as_uuid=True),
        ForeignKey("products.id"),
        nullable=False,
        index=True,
    )

    url = Column(
        Text,
        nullable=False,
    )

    sort_order = Column(
        Integer,
        nullable=False,
    )

    # Valeur d'option illustrée (ex. "Rose") ; None = photo commune à toutes
    option_value = Column(String(100), nullable=True)

    product = relationship("Product", back_populates="images")

    def __repr__(self):
        return f"<ProductImage product={self.product_id} sort={self.sort_order}>"

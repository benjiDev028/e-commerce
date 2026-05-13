from sqlalchemy import Column, String, Integer, ForeignKey, text
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship

from app.db.base import Base


class CategoryAttribute(Base):
    __tablename__ = "category_attributes"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    category_id = Column(
        UUID(as_uuid=True),
        ForeignKey("categories.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # Ex : "Taille", "Couleur", "Capacité"
    name = Column(String(50), nullable=False)

    # size | color | number | other
    type = Column(String(20), nullable=False)

    # ["S", "M", "L", "XL"] ou ["Noir", "Blanc"]
    values = Column(JSONB, nullable=False)

    # Ordre d'affichage
    position = Column(Integer, nullable=False, server_default=text("0"))

    category = relationship("Category", back_populates="category_attributes")

    def __repr__(self):
        return f"<CategoryAttribute {self.name} category_id={self.category_id}>"

import uuid
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base


class UserAddress(Base):
    """Modèle représentant une adresse de livraison d'un utilisateur."""

    __tablename__ = "user_addresses"

    # Identifiant unique de l'adresse
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    # Référence vers l'utilisateur propriétaire de l'adresse
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)

    # Étiquette de l'adresse (ex: maison, bureau)
    label = Column(String(50), nullable=True)

    # Nom de la rue
    street = Column(String(255), nullable=True)

    # Numéro civique (ex: 3030)
    number = Column(String(20), nullable=True)

    # Ville
    city = Column(String(100), nullable=False)

    # Commune (ex. Gombe, Kampemba) — subdivision des villes de RDC, repère du livreur
    commune = Column(String(100), nullable=True)

    # Province ou état
    province = Column(String(100), nullable=True)

    # Code postal
    postal_code = Column(String(20), nullable=False)

    # Code pays ISO 3166-1 (ex: CA, US, FR)
    country_code = Column(String(3), nullable=False)

    # Instructions spéciales pour la livraison
    delivery_instructions = Column(Text, nullable=True)

    # Indique si c'est l'adresse par défaut de l'utilisateur
    is_default = Column(Boolean, default=False, nullable=False)

    # Dates de création et de modification automatiques
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())

    def __repr__(self):
        return f"<UserAddress {self.label} - {self.city} (user={self.user_id})>"
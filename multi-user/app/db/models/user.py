# app/db/models/user.py
import uuid
import enum
from datetime import datetime

from sqlalchemy import Column, String, Boolean, DateTime, Enum, Index, text, func
from sqlalchemy.dialects.postgresql import UUID
from app.db.base import Base  # Base commun à tous les modèles

# ---------------------------
# Enum pour le rôle utilisateur
# ---------------------------
class UserRole(str, enum.Enum):
    customer = "customer"
    owner = "owner"
    admin = "admin"

# ---------------------------
# Modèle User
# ---------------------------
class User(Base):
    __tablename__ = "users"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),  # UUID côté DB
        nullable=False,
    )

    email = Column(
        String(255),
        unique=True,
        nullable=False,
        index=True,
    )

    # NULL pour un compte créé via un fournisseur externe (Google) :
    # verify_password() renvoie alors False → connexion par mot de passe refusée.
    password_hash = Column(
        String(255),
        nullable=True,
    )

    role = Column(
        Enum(UserRole, name="userrole"),
        nullable=False,
        server_default="customer",
    )

    is_active = Column(
        Boolean,
        nullable=False,
        server_default=text("true"),
    )

    email_verified = Column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )

    first_name = Column(String(50), nullable=True)
    last_name = Column(String(50), nullable=True)
    phone_number = Column(String(20), nullable=True)

    # Relances (panier abandonné, alertes favoris) — désinscription en 1 clic
    marketing_emails = Column(Boolean, nullable=False, server_default=text("true"))

    # Preuve légale de consentement aux CGU/CGV (horodatage + version acceptée)
    terms_accepted_at = Column(DateTime(timezone=True), nullable=True)
    terms_version = Column(String(20), nullable=True)

    # Compte supprimé : données personnelles effacées, ligne gardée pour l'historique
    deleted_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),  # timestamp côté DB
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    # Index supplémentaire sur email si nécessaire
    __table_args__ = (
        Index("ix_users_email", "email"),
    )

    # ---------------------------
    # Pour debug / logs
    # ---------------------------
    def __repr__(self):
        return f"<User {self.email} ({self.role})>"
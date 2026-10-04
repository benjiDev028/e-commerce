from sqlalchemy import Column, DateTime, ForeignKey, Index, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func, text

from app.db.base import Base


class UserIdentity(Base):
    """Compte externe (Google, Facebook…) rattaché à un utilisateur.

    L'utilisateur est identifié par l'ID stable du fournisseur
    (`provider_user_id`, le `sub` Google), jamais par l'email qui peut changer.
    """
    __tablename__ = "user_identities"

    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        server_default=text("gen_random_uuid()"),
    )

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )

    provider = Column(String(20), nullable=False)          # "google"
    provider_user_id = Column(String(255), nullable=False)  # `sub` du fournisseur
    email = Column(String(255), nullable=True)              # email vu à la liaison (info)

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint("provider", "provider_user_id", name="uq_user_identities_provider_sub"),
        Index("ix_user_identities_user_id", "user_id"),
    )

    def __repr__(self):
        return f"<UserIdentity {self.provider} user_id={self.user_id}>"

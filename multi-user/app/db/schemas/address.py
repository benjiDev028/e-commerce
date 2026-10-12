from typing import Optional
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field, field_validator


class AddressBase(BaseModel):
    """Champs de base partagés entre les différents schémas d'adresse."""

    # Étiquette de l'adresse (ex: maison, bureau)
    label: Optional[str] = Field(None, max_length=50)

    # Nom de la rue
    street: Optional[str] = Field(None, max_length=255)

    # Numéro civique
    number: Optional[str] = Field(None, max_length=20)

    # Ville (obligatoire)
    city: str = Field(..., min_length=1, max_length=100)

    # Commune (ex. Gombe) — demandée par le frontend, obligatoire à Kinshasa
    commune: Optional[str] = Field(None, max_length=100)

    # Province ou état
    province: Optional[str] = Field(None, max_length=100)

    # Code postal : facultatif (peu utilisé en RDC), enregistré vide s'il manque
    postal_code: Optional[str] = Field("", max_length=20)

    # Code pays ISO (obligatoire)
    country_code: str = Field(..., min_length=2, max_length=3)

    # Instructions de livraison
    delivery_instructions: Optional[str] = Field(None, max_length=500)

    # Adresse par défaut
    is_default: bool = Field(False)

    @field_validator("postal_code")
    @classmethod
    def postal_code_clean(cls, v: Optional[str]) -> str:
        """Espaces retirés, majuscules ; absent → chaîne vide (colonne NOT NULL)."""
        return (v or "").strip().upper()

    @field_validator("country_code")
    @classmethod
    def country_code_uppercase(cls, v: str) -> str:
        """Convertit le code pays en majuscules."""
        return v.strip().upper()


class AddressCreate(AddressBase):
    """Schéma utilisé pour la création d'une adresse."""
    pass


class AddressUpdate(BaseModel):
    """Schéma utilisé pour la mise à jour partielle d'une adresse."""

    label: Optional[str] = Field(None, max_length=50)
    street: Optional[str] = Field(None, max_length=255)
    number: Optional[str] = Field(None, max_length=20)
    city: Optional[str] = Field(None, min_length=1, max_length=100)
    commune: Optional[str] = Field(None, max_length=100)
    province: Optional[str] = Field(None, max_length=100)
    postal_code: Optional[str] = Field(None, max_length=20)
    country_code: Optional[str] = Field(None, min_length=2, max_length=3)
    delivery_instructions: Optional[str] = Field(None, max_length=500)
    is_default: Optional[bool] = None


class AddressRead(AddressBase):
    """Schéma retourné par l'API après lecture en base de données."""

    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AddressResponse(BaseModel):
    """Schéma de réponse contrôlant les champs retournés à l'utilisateur."""

    id: UUID
    label: Optional[str]
    street: Optional[str]
    number: Optional[str]
    city: str
    commune: Optional[str] = None
    province: Optional[str]
    postal_code: str
    country_code: str
    delivery_instructions: Optional[str]
    is_default: bool
    created_at: datetime

    model_config = {"from_attributes": True}
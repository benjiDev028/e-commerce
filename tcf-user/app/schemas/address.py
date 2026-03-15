import re
from typing import Optional
from uuid import UUID
from datetime import datetime

from pydantic import BaseModel, Field, field_validator, model_validator


class AddressBase(BaseModel):
    city: str = Field(..., min_length=1, max_length=100)
    province: Optional[str] = Field(None, max_length=100)
    postal_code: str = Field(..., min_length=1, max_length=20)
    country_code: str = Field(..., min_length=2, max_length=3)
    delivery_instructions: Optional[str] = Field(None, max_length=500)
    is_default: bool = Field(False)

    @field_validator("postal_code")
    @classmethod
    def postal_code_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Le code postal ne peut pas être vide.")
        return v.strip().upper()

    @field_validator("country_code")
    @classmethod
    def country_code_uppercase(cls, v: str) -> str:
        return v.strip().upper()


class AddressCreate(AddressBase):
    pass


class AddressUpdate(BaseModel):
    city: Optional[str] = Field(None, min_length=1, max_length=100)
    province: Optional[str] = Field(None, max_length=100)
    postal_code: Optional[str] = Field(None, min_length=1, max_length=20)
    country_code: Optional[str] = Field(None, min_length=2, max_length=3)
    delivery_instructions: Optional[str] = Field(None, max_length=500)
    is_default: Optional[bool] = None
    
    label: Optional[str] = Field(None, max_length=50)
    street: Optional[str] = Field(None, max_length=255)
    number: Optional[str] = Field(None, max_length=20)
    @field_validator("postal_code")
    @classmethod
    def postal_code_not_blank(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not v.strip():
            raise ValueError("Le code postal ne peut pas être vide.")
        return v.strip().upper() if v else v


class AddressRead(AddressBase):
    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}

class AddressResponse(BaseModel):
    id: UUID
    label: Optional[str]
    street: Optional[str]
    number: Optional[str]
    city: str
    province: Optional[str]
    postal_code: str
    country_code: str
    delivery_instructions: Optional[str]
    is_default: bool
    created_at: datetime

    model_config = {"from_attributes": True}

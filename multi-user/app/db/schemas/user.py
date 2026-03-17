from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import uuid

class UserRead(BaseModel):
    id: uuid.UUID
    email: str
    role: str
    is_active: bool
    email_verified: bool
    first_name: Optional[str]
    last_name: Optional[str]
    phone_number: Optional[str]
    created_at: datetime
    updated_at: datetime

    # ✅ Pydantic v2 config
    model_config = {
        "from_attributes": True  # nécessaire pour .from_orm()
    }


class UserCreate(BaseModel):
    email: str
    password: str
    first_name: Optional[str]
    last_name: Optional[str]
    phone_number: Optional[str]

    model_config = {
        "from_attributes": True
    }
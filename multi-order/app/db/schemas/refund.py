from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class RefundRead(BaseModel):
    """Vue client d'une demande de remboursement."""
    model_config = ConfigDict(json_encoders={Decimal: float})

    id: str
    order_id: str
    order_code: str | None = None
    tenant_id: int
    tenant_name: str | None = None
    source: str
    reason: str
    reason_label: str
    message: str | None = None
    photo_count: int = 0
    order_total: Decimal
    currency: str
    payment_mode: str
    status: str
    amount_approved: Decimal | None = None
    admin_note: str | None = None
    refund_reference: str | None = None
    created_at: datetime
    decided_at: datetime | None = None
    completed_at: datetime | None = None


class RefundInternalRead(RefundRead):
    """Vue admin / boutique : commentaire du vendeur et coordonnées du client."""
    seller_comment: str | None = None
    customer_email: str | None = None
    customer_name: str | None = None
    order_status: str | None = None
    decided_by: str | None = None


class RefundEligibility(BaseModel):
    """Réclamation d'une commande côté client : possible ? jusqu'à quand ? existante ?"""
    can_request: bool
    unavailable_reason: str | None = None
    deadline: datetime | None = None
    claim_days: int
    request: RefundRead | None = None


class RefundListResponse(BaseModel):
    data: list[RefundInternalRead]
    total: int
    page: int
    limit: int
    counts: dict[str, int] = Field(default_factory=dict)


class RefundDecisionRequest(BaseModel):
    decision: Literal["APPROVE", "REJECT"]
    amount: Decimal | None = Field(default=None, gt=0)
    note: str | None = Field(default=None, max_length=2000)


class RefundCompleteRequest(BaseModel):
    reference: str = Field(min_length=1, max_length=255)
    note: str | None = Field(default=None, max_length=2000)


class SellerCommentRequest(BaseModel):
    comment: str = Field(min_length=1, max_length=2000)

"""Pydantic schemas for COD and UPI payments."""

from datetime import datetime

from pydantic import BaseModel, Field

from app.models import PaymentMethod, PaymentStatus


class UpiInfoOut(BaseModel):
    """Merchant UPI details for customer payments."""

    upi_number: str
    upi_vpa: str
    merchant_name: str


class PaymentChargeIn(BaseModel):
    """Payload to record a COD or UPI payment for an order."""

    order_id: int
    order_number: str = Field(min_length=1, max_length=20)
    customer_phone: str = Field(min_length=10, max_length=15)
    amount: float = Field(gt=0)
    method: PaymentMethod
    upi_ref: str | None = Field(default=None, max_length=64)


class PaymentOut(BaseModel):
    """Public payment receipt representation."""

    id: int
    order_id: int
    order_number: str
    customer_phone: str
    amount: float
    method: PaymentMethod
    status: PaymentStatus
    upi_vpa: str | None = None
    provider_ref: str
    created_at: datetime

    model_config = {"from_attributes": True}

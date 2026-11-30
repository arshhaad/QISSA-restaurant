"""Pydantic schemas for order notifications."""

from datetime import datetime

from pydantic import BaseModel, Field


class NotificationCreateIn(BaseModel):
    """Payload to store a new customer notification."""

    customer_phone: str = Field(min_length=10, max_length=15)
    order_id: int
    order_number: str = Field(min_length=1, max_length=20)
    status: str = Field(min_length=1, max_length=20)
    title: str = Field(min_length=1, max_length=120)
    message: str = Field(min_length=1, max_length=300)


class NotificationOut(BaseModel):
    """Public notification representation."""

    id: int
    customer_phone: str
    order_id: int
    order_number: str
    status: str
    title: str
    message: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}

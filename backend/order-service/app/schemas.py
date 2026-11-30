"""Pydantic request and response schemas for orders."""

from datetime import datetime

from pydantic import BaseModel, Field

from app.models import OrderStatus


class OrderItemIn(BaseModel):
    """Line item submitted during checkout."""

    dish_name: str = Field(min_length=1, max_length=120)
    is_veg: bool = False
    unit_price: float = Field(gt=0)
    quantity: int = Field(ge=1, le=50)


class OrderCreateIn(BaseModel):
    """Payload to place a new order."""

    customer_phone: str = Field(min_length=10, max_length=15)
    customer_name: str = Field(min_length=1, max_length=120)
    delivery_address: str = Field(min_length=3, max_length=300)
    items: list[OrderItemIn] = Field(min_length=1)


class OrderStatusUpdateIn(BaseModel):
    """Payload to update an order's status."""

    status: OrderStatus
    cancelled_by: str = ""
    cancellation_reason: str = ""


class OrderAssignIn(BaseModel):
    """Payload to assign or reassign a delivery agent to an order."""

    delivery_agent_id: int | None = None
    delivery_agent_name: str = ""
    delivery_agent_phone: str = ""


class OrderItemOut(BaseModel):
    """Public line item representation."""

    id: int
    dish_name: str
    is_veg: bool
    unit_price: float
    quantity: int

    model_config = {"from_attributes": True}


class OrderOut(BaseModel):
    """Public order representation."""

    id: int
    order_number: str
    customer_phone: str
    customer_name: str
    delivery_address: str
    total_amount: float
    status: OrderStatus
    delivery_agent_id: int | None = None
    delivery_agent_name: str = ""
    delivery_agent_phone: str = ""
    delivery_earning: float = 0.0
    delivered_at: datetime | None = None
    cancelled_at: datetime | None = None
    cancelled_by: str = ""
    cancellation_reason: str = ""
    created_at: datetime
    items: list[OrderItemOut] = []

    model_config = {"from_attributes": True}

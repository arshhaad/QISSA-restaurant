"""Pydantic schemas for delivery agents, wallet transactions, performance, and reviews."""

from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.models import WalletTxType
from app.phone import normalize_indian_phone


class AgentCreateIn(BaseModel):
    """Payload to register a new delivery agent."""

    name: str = Field(min_length=1, max_length=120)
    phone_number: str = Field(min_length=10, max_length=20)
    vehicle_info: str = ""
    notes: str = ""
    commission_per_order: float = Field(default=40.0, ge=0.0, le=5000.0)
    joining_date: datetime | None = None

    @field_validator("phone_number")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        return normalize_indian_phone(value)


class AgentPatchIn(BaseModel):
    """Payload to update agent profile, block status, or availability."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    phone_number: str | None = Field(default=None, min_length=10, max_length=20)
    vehicle_info: str | None = None
    notes: str | None = None
    is_active: bool | None = None
    is_blocked: bool | None = None
    is_available: bool | None = None
    commission_per_order: float | None = Field(default=None, ge=0.0, le=5000.0)

    @field_validator("phone_number")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return normalize_indian_phone(value)


class AgentWalletTxIn(BaseModel):
    """Payload for admin wallet adjustment or payout."""

    tx_type: WalletTxType
    amount: float = Field(ne=0.0)
    description: str = Field(default="", max_length=300)


class AgentWalletTxOut(BaseModel):
    """Public wallet transaction representation."""

    id: int
    agent_id: int
    tx_type: str
    amount: float
    order_id: int | None = None
    order_number: str = ""
    description: str = ""
    created_at: datetime

    model_config = {"from_attributes": True}


class AgentReviewCreateIn(BaseModel):
    """Payload to submit a customer review for a delivered order's delivery agent."""

    order_id: int
    order_number: str = ""
    agent_id: int | None = None
    customer_phone: str = Field(min_length=10, max_length=20)
    customer_name: str = Field(min_length=1, max_length=120)
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=2, max_length=500)


class AgentReviewOut(BaseModel):
    """Public delivery agent review representation."""

    id: int
    agent_id: int
    agent_name: str = ""
    order_id: int
    order_number: str = ""
    customer_phone: str
    customer_name: str
    rating: int
    comment: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AgentPerformanceOut(BaseModel):
    """Aggregated activity and performance metrics for a delivery agent."""

    joining_date: datetime
    total_joined_days: int
    active_days: int
    inactive_days: int
    last_active_date: datetime | None = None
    total_deliveries: int
    total_cancelled: int
    assigned_active_orders: int
    today_assigned_orders: int
    today_completed_orders: int
    average_rating: float | None = None
    review_count: int


class AgentSummaryOut(BaseModel):
    """Delivery agent record combined with performance and wallet summary."""

    id: int
    name: str
    phone_number: str
    vehicle_info: str = ""
    notes: str = ""
    is_active: bool
    is_blocked: bool
    is_available: bool
    commission_per_order: float
    wallet_balance: float
    total_earnings: float
    total_payouts: float
    joining_date: datetime
    last_active_date: datetime | None = None
    created_at: datetime
    performance: AgentPerformanceOut


class AgentDetailOut(BaseModel):
    """Full delivery agent details including orders, transactions, and reviews."""

    agent: AgentSummaryOut
    orders: list[dict] = []
    transactions: list[AgentWalletTxOut] = []
    reviews: list[AgentReviewOut] = []


class AgentOtpRequestIn(BaseModel):
    """Payload to request a login OTP on the /agent portal."""

    phone_number: str = Field(min_length=10, max_length=20)

    @field_validator("phone_number")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        return normalize_indian_phone(value)


class AgentOtpRequestOut(BaseModel):
    """Response after issuing an agent login OTP."""

    phone_number: str
    agent_name: str
    message: str
    expires_in_seconds: int
    dev_otp: str | None = None


class AgentOtpVerifyIn(BaseModel):
    """Payload to verify an agent OTP."""

    phone_number: str = Field(min_length=10, max_length=20)
    otp: str = Field(min_length=6, max_length=6)

    @field_validator("phone_number")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        return normalize_indian_phone(value)


class AgentTokenOut(BaseModel):
    """Authenticated agent session token and profile summary."""

    access_token: str
    token_type: str = "bearer"
    agent: AgentSummaryOut


class InternalCommissionIn(BaseModel):
    """Internal notification from order-service when an assigned order is delivered."""

    agent_id: int
    order_id: int
    order_number: str = ""

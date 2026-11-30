"""Pydantic request and response schemas for phone-only auth."""

from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field

from app.phone import normalize_indian_phone

IndianPhone = Annotated[str, AfterValidator(normalize_indian_phone)]


class RequestOtpIn(BaseModel):
    """Payload to request an OTP for an Indian mobile number."""

    phone_number: IndianPhone


class RequestOtpOut(BaseModel):
    """Response after issuing an OTP."""

    phone_number: str
    message: str
    expires_in_seconds: int
    dev_otp: str | None = None


class VerifyOtpIn(BaseModel):
    """Payload to verify an OTP and issue a JWT."""

    phone_number: IndianPhone
    otp: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class UserOut(BaseModel):
    """Public representation of an authenticated user."""

    id: int
    phone_number: str
    is_verified: bool
    created_at: datetime
    last_login_at: datetime

    model_config = {"from_attributes": True}


class TokenOut(BaseModel):
    """JWT access token response."""

    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    user: UserOut

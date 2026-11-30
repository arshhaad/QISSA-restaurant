"""Pydantic schemas for customer profiles."""

from datetime import datetime

from pydantic import BaseModel, Field


class UserProfileCreateIn(BaseModel):
    """Payload to create a customer profile."""

    phone_number: str = Field(min_length=10, max_length=15)
    name: str = Field(default="", max_length=120)
    default_address: str = Field(default="", max_length=300)
    notes: str = Field(default="", max_length=240)
    is_active: bool = True


class UserProfileUpsertIn(BaseModel):
    """Payload to update or create a customer's own profile and address by phone."""

    phone_number: str = Field(min_length=10, max_length=15)
    name: str | None = Field(default=None, max_length=120)
    first_name: str | None = Field(default=None, max_length=60)
    last_name: str | None = Field(default=None, max_length=60)
    address_line: str | None = Field(default=None, max_length=200)
    town: str | None = Field(default=None, max_length=100)
    landmark: str | None = Field(default=None, max_length=140)
    default_address: str | None = Field(default=None, max_length=300)


class UserProfilePatchIn(BaseModel):
    """Partial update payload (e.g. block/unblock or edit profile)."""

    name: str | None = Field(default=None, max_length=120)
    default_address: str | None = Field(default=None, max_length=300)
    notes: str | None = Field(default=None, max_length=240)
    is_active: bool | None = None


class UserProfileOut(BaseModel):
    """Public representation of a customer profile."""

    id: int
    phone_number: str
    name: str
    first_name: str
    last_name: str
    address_line: str
    town: str
    landmark: str
    default_address: str
    notes: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class UserAddressCreateIn(BaseModel):
    """Payload to save a new delivery address."""

    phone_number: str = Field(min_length=10, max_length=15)
    first_name: str = Field(min_length=1, max_length=60)
    last_name: str = Field(default="", max_length=60)
    address_line: str = Field(min_length=2, max_length=200)
    town: str = Field(min_length=2, max_length=100)
    landmark: str = Field(default="", max_length=140)


class UserAddressOut(BaseModel):
    """Public representation of a saved delivery address."""

    id: int
    phone_number: str
    first_name: str
    last_name: str
    address_line: str
    town: str
    landmark: str
    created_at: datetime

    model_config = {"from_attributes": True}

"""API routes for customer profiles, saved addresses, and admin block status."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app import service
from app.database import get_db
from app.schemas import (
    UserAddressCreateIn,
    UserAddressOut,
    UserProfileCreateIn,
    UserProfileOut,
    UserProfilePatchIn,
    UserProfileUpsertIn,
)

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserProfileOut])
def list_users(db: Session = Depends(get_db)) -> list[UserProfileOut]:
    """List all customer profiles, newest first."""
    return service.list_users(db)


@router.get("/by-phone/{phone_number}", response_model=UserProfileOut)
def get_or_create_by_phone(phone_number: str, db: Session = Depends(get_db)) -> UserProfileOut:
    """Return a customer profile for the given phone, creating an active profile if new."""
    return service.get_or_create_by_phone(phone_number, db)


@router.put("/profile", response_model=UserProfileOut)
def upsert_profile(payload: UserProfileUpsertIn, db: Session = Depends(get_db)) -> UserProfileOut:
    """Create or update a customer's profile and structured delivery address."""
    return service.upsert_profile(payload, db)


@router.post("", response_model=UserProfileOut, status_code=status.HTTP_201_CREATED)
def create_user(payload: UserProfileCreateIn, db: Session = Depends(get_db)) -> UserProfileOut:
    """Create a customer profile (used by admin)."""
    return service.create_user(payload, db)


@router.patch("/{user_id}", response_model=UserProfileOut)
def patch_user(
    user_id: int,
    payload: UserProfilePatchIn,
    db: Session = Depends(get_db),
) -> UserProfileOut:
    """Update customer details or block/unblock (is_active)."""
    return service.patch_user(user_id, payload, db)


@router.get("/addresses", response_model=list[UserAddressOut])
def list_addresses(
    phone: str = Query(..., description="Customer phone number"),
    db: Session = Depends(get_db),
) -> list[UserAddressOut]:
    """List all saved delivery addresses for a customer phone number."""
    return service.list_addresses(phone, db)


@router.post("/addresses", response_model=UserAddressOut, status_code=status.HTTP_201_CREATED)
def create_address(payload: UserAddressCreateIn, db: Session = Depends(get_db)) -> UserAddressOut:
    """Save a new delivery address for a customer."""
    return service.create_address(payload, db)


@router.delete("/addresses/{address_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_address(address_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a saved delivery address."""
    service.delete_address(address_id, db)


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(user_id: int, db: Session = Depends(get_db)) -> None:
    """Delete a customer profile."""
    service.delete_user(user_id, db)

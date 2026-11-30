"""Business logic layer for customer profiles, saved addresses, and admin block status."""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import UserAddress, UserProfile
from app.schemas import (
    UserAddressCreateIn,
    UserAddressOut,
    UserProfileCreateIn,
    UserProfileOut,
    UserProfilePatchIn,
    UserProfileUpsertIn,
)


def _format_address(address_line: str, town: str, landmark: str) -> str:
    parts = [address_line, town, f"Near {landmark}" if landmark else ""]
    return ", ".join(p for p in parts if p)


def _ensure_active_profile(clean_phone: str, db: Session) -> UserProfile:
    user = db.query(UserProfile).filter(UserProfile.phone_number == clean_phone).first()
    if user is None:
        user = UserProfile(phone_number=clean_phone, is_active=True)
        db.add(user)
    elif not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is blocked by QISSA Admin.",
        )
    return user


def list_users(db: Session) -> list[UserProfileOut]:
    """List all customer profiles, newest first."""
    users = db.query(UserProfile).order_by(UserProfile.id.desc()).all()
    return [UserProfileOut.model_validate(u) for u in users]


def get_or_create_by_phone(phone_number: str, db: Session) -> UserProfileOut:
    """Return a customer profile for the given phone, creating an active profile if new."""
    clean_phone = phone_number.strip()
    user = db.query(UserProfile).filter(UserProfile.phone_number == clean_phone).first()
    if user is None:
        user = UserProfile(phone_number=clean_phone, is_active=True)
        db.add(user)
        db.commit()
        db.refresh(user)
    return UserProfileOut.model_validate(user)


def upsert_profile(payload: UserProfileUpsertIn, db: Session) -> UserProfileOut:
    """Create or update a customer's profile and structured delivery address."""
    user = _ensure_active_profile(payload.phone_number.strip(), db)

    if payload.first_name is not None:
        user.first_name = payload.first_name.strip()
    if payload.last_name is not None:
        user.last_name = payload.last_name.strip()
    if payload.address_line is not None:
        user.address_line = payload.address_line.strip()
    if payload.town is not None:
        user.town = payload.town.strip()
    if payload.landmark is not None:
        user.landmark = payload.landmark.strip()

    if payload.name is not None:
        user.name = payload.name.strip()
    elif user.first_name or user.last_name:
        user.name = " ".join(p for p in (user.first_name, user.last_name) if p)

    if payload.default_address is not None:
        user.default_address = payload.default_address.strip()
    else:
        formatted = _format_address(user.address_line, user.town, user.landmark)
        if formatted:
            user.default_address = formatted

    db.commit()
    db.refresh(user)
    return UserProfileOut.model_validate(user)


def create_user(payload: UserProfileCreateIn, db: Session) -> UserProfileOut:
    """Create a customer profile (used by admin)."""
    clean_phone = payload.phone_number.strip()
    if db.query(UserProfile).filter(UserProfile.phone_number == clean_phone).first() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Customer with this phone number already exists.",
        )

    user = UserProfile(
        phone_number=clean_phone,
        name=payload.name.strip(),
        default_address=payload.default_address.strip(),
        notes=payload.notes.strip(),
        is_active=payload.is_active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserProfileOut.model_validate(user)


def patch_user(user_id: int, payload: UserProfilePatchIn, db: Session) -> UserProfileOut:
    """Update customer details or block/unblock (is_active)."""
    user = db.get(UserProfile, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")

    if payload.name is not None:
        user.name = payload.name.strip()
    if payload.default_address is not None:
        user.default_address = payload.default_address.strip()
    if payload.notes is not None:
        user.notes = payload.notes.strip()
    if payload.is_active is not None:
        user.is_active = payload.is_active

    db.commit()
    db.refresh(user)
    return UserProfileOut.model_validate(user)


def list_addresses(phone: str, db: Session) -> list[UserAddressOut]:
    """List all saved delivery addresses for a customer phone number."""
    clean_phone = phone.strip()
    addresses = (
        db.query(UserAddress)
        .filter(UserAddress.phone_number == clean_phone)
        .order_by(UserAddress.id.desc())
        .all()
    )
    if not addresses:
        profile = db.query(UserProfile).filter(UserProfile.phone_number == clean_phone).first()
        if profile and profile.address_line and profile.town:
            seeded = UserAddress(
                phone_number=clean_phone,
                first_name=profile.first_name or profile.name or "Customer",
                last_name=profile.last_name or "",
                address_line=profile.address_line,
                town=profile.town,
                landmark=profile.landmark or "",
            )
            db.add(seeded)
            db.commit()
            db.refresh(seeded)
            addresses = [seeded]
    return [UserAddressOut.model_validate(a) for a in addresses]


def create_address(payload: UserAddressCreateIn, db: Session) -> UserAddressOut:
    """Save a new delivery address for a customer."""
    profile = _ensure_active_profile(payload.phone_number.strip(), db)

    addr = UserAddress(
        phone_number=profile.phone_number,
        first_name=payload.first_name.strip(),
        last_name=payload.last_name.strip(),
        address_line=payload.address_line.strip(),
        town=payload.town.strip(),
        landmark=payload.landmark.strip(),
    )
    db.add(addr)

    full_name = " ".join(p for p in (addr.first_name, addr.last_name) if p)
    if not profile.name:
        profile.name = full_name
    profile.first_name = addr.first_name
    profile.last_name = addr.last_name
    profile.address_line = addr.address_line
    profile.town = addr.town
    profile.landmark = addr.landmark
    profile.default_address = _format_address(addr.address_line, addr.town, addr.landmark)

    db.commit()
    db.refresh(addr)
    return UserAddressOut.model_validate(addr)


def delete_address(address_id: int, db: Session) -> None:
    """Delete a saved delivery address."""
    addr = db.get(UserAddress, address_id)
    if addr is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")
    db.delete(addr)
    db.commit()


def delete_user(user_id: int, db: Session) -> None:
    """Delete a customer profile."""
    user = db.get(UserProfile, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found.")
    db.delete(user)
    db.commit()

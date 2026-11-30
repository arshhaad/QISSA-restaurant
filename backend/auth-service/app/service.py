"""Business logic layer for Indian phone-number-only authentication."""

import secrets
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.models import AuthUser, OtpRecord
from app.schemas import RequestOtpIn, RequestOtpOut, TokenOut, UserOut, VerifyOtpIn
from app.security import create_access_token, decode_access_token


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    """Ensure SQLite-returned naive datetimes are treated as UTC."""
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def resolve_user_from_token(token: str, db: Session) -> AuthUser:
    """Decode a Bearer JWT and load the corresponding AuthUser."""
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except (ValueError, KeyError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token.",
        ) from exc

    user = db.get(AuthUser, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found.",
        )
    return user


def request_otp(payload: RequestOtpIn, db: Session) -> RequestOtpOut:
    """Invalidate older OTPs and generate a fresh 6-digit OTP."""
    db.query(OtpRecord).filter(
        OtpRecord.phone_number == payload.phone_number,
        OtpRecord.used.is_(False),
    ).update({"used": True})

    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = _utcnow() + timedelta(minutes=settings.otp_expire_minutes)
    record = OtpRecord(
        phone_number=payload.phone_number,
        otp_code=otp_code,
        expires_at=expires_at,
    )
    db.add(record)
    db.commit()

    return RequestOtpOut(
        phone_number=payload.phone_number,
        message="OTP sent to your Indian mobile number.",
        expires_in_seconds=settings.otp_expire_minutes * 60,
        dev_otp=otp_code if settings.dev_return_otp else None,
    )


def verify_otp(payload: VerifyOtpIn, db: Session) -> TokenOut:
    """Validate an active OTP and issue a signed JWT access token."""
    record = (
        db.query(OtpRecord)
        .filter(
            OtpRecord.phone_number == payload.phone_number,
            OtpRecord.used.is_(False),
        )
        .order_by(OtpRecord.id.desc())
        .first()
    )

    if record is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new OTP.",
        )

    now = _utcnow()
    if _as_utc(record.expires_at) < now:
        record.used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new one.",
        )

    if record.attempts >= settings.otp_max_attempts:
        record.used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed attempts. Please request a new OTP.",
        )

    if not secrets.compare_digest(record.otp_code, payload.otp):
        record.attempts += 1
        if record.attempts >= settings.otp_max_attempts:
            record.used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect OTP.",
        )

    record.used = True

    user = db.query(AuthUser).filter(AuthUser.phone_number == payload.phone_number).first()
    if user is None:
        user = AuthUser(phone_number=payload.phone_number, is_verified=True, last_login_at=now)
        db.add(user)
    else:
        user.last_login_at = now

    db.commit()
    db.refresh(user)

    token = create_access_token(user_id=user.id, phone_number=user.phone_number)
    return TokenOut(
        access_token=token,
        expires_in_seconds=settings.access_token_expire_minutes * 60,
        user=UserOut.model_validate(user),
    )

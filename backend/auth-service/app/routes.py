"""API routes for Indian phone-number-only authentication."""

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app import service
from app.database import get_db
from app.models import AuthUser
from app.schemas import RequestOtpIn, RequestOtpOut, TokenOut, UserOut, VerifyOtpIn

router = APIRouter(prefix="/auth", tags=["auth"])
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AuthUser:
    """Resolve the currently authenticated user from the Bearer JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
        )
    return service.resolve_user_from_token(credentials.credentials, db)


@router.post("/request-otp", response_model=RequestOtpOut)
def request_otp(payload: RequestOtpIn, db: Session = Depends(get_db)) -> RequestOtpOut:
    """Generate and store a 6-digit OTP for a validated Indian mobile number."""
    return service.request_otp(payload, db)


@router.post("/verify-otp", response_model=TokenOut)
def verify_otp(payload: VerifyOtpIn, db: Session = Depends(get_db)) -> TokenOut:
    """Verify the OTP for an Indian mobile number and return a JWT."""
    return service.verify_otp(payload, db)


@router.get("/me", response_model=UserOut)
def get_me(current_user: AuthUser = Depends(get_current_user)) -> UserOut:
    """Return the authenticated user's phone-based profile."""
    return UserOut.model_validate(current_user)

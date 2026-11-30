"""API routes for customer notifications."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app import service
from app.database import get_db
from app.schemas import NotificationCreateIn, NotificationOut

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.post("", response_model=NotificationOut, status_code=status.HTTP_201_CREATED)
def create_notification(
    payload: NotificationCreateIn,
    db: Session = Depends(get_db),
) -> NotificationOut:
    """Create and persist a customer notification."""
    return service.create_notification(payload, db)


@router.get("", response_model=list[NotificationOut])
def list_notifications(
    phone: str = Query(..., description="Customer phone number"),
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    """List notifications for a customer phone number, newest first."""
    return service.list_notifications(phone, db)


@router.patch("/{notification_id}/read", response_model=NotificationOut)
def mark_as_read(notification_id: int, db: Session = Depends(get_db)) -> NotificationOut:
    """Mark a single notification as read."""
    return service.mark_as_read(notification_id, db)


@router.post("/mark-all-read")
def mark_all_as_read(
    phone: str = Query(..., description="Customer phone number"),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    """Mark all unread notifications for a customer as read."""
    return service.mark_all_as_read(phone, db)

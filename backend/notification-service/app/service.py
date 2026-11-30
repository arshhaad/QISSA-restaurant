"""Business logic layer for customer order notifications."""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models import Notification
from app.schemas import NotificationCreateIn, NotificationOut


def create_notification(payload: NotificationCreateIn, db: Session) -> NotificationOut:
    """Create and persist a customer notification."""
    notif = Notification(
        customer_phone=payload.customer_phone.strip(),
        order_id=payload.order_id,
        order_number=payload.order_number.strip(),
        status=payload.status.strip(),
        title=payload.title.strip(),
        message=payload.message.strip(),
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


def list_notifications(phone: str, db: Session) -> list[NotificationOut]:
    """List notifications for a customer phone number, newest first."""
    items = (
        db.query(Notification)
        .filter(Notification.customer_phone == phone.strip())
        .order_by(Notification.id.desc())
        .all()
    )
    return [NotificationOut.model_validate(item) for item in items]


def mark_as_read(notification_id: int, db: Session) -> NotificationOut:
    """Mark a single notification as read."""
    notif = db.get(Notification, notification_id)
    if notif is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationOut.model_validate(notif)


def mark_all_as_read(phone: str, db: Session) -> dict[str, int]:
    """Mark all unread notifications for a customer as read."""
    updated = (
        db.query(Notification)
        .filter(
            Notification.customer_phone == phone.strip(),
            Notification.is_read.is_(False),
        )
        .update({"is_read": True})
    )
    db.commit()
    return {"marked_read": updated}

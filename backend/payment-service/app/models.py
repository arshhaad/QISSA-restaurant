"""ORM models for COD and UPI payments."""

from datetime import datetime, timezone
from enum import StrEnum

from sqlalchemy import DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class PaymentMethod(StrEnum):
    """Supported payment methods."""

    COD = "COD"
    UPI = "UPI"


class PaymentStatus(StrEnum):
    """Payment lifecycle states."""

    PENDING = "PENDING"
    PAID = "PAID"


class Payment(Base):
    """Recorded payment transaction for a customer order."""

    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    order_id: Mapped[int] = mapped_column(Integer, unique=True, index=True, nullable=False)
    order_number: Mapped[str] = mapped_column(String(20), nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(15), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    method: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[str] = mapped_column(String(15), nullable=False)
    upi_vpa: Mapped[str | None] = mapped_column(String(60), nullable=True)
    provider_ref: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

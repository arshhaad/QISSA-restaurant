"""API routes for COD and UPI payments."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app import service
from app.database import get_db
from app.schemas import PaymentChargeIn, PaymentOut, UpiInfoOut

router = APIRouter(prefix="/payments", tags=["payments"])


@router.get("/upi-info", response_model=UpiInfoOut)
def get_upi_info() -> UpiInfoOut:
    """Return QISSA's merchant UPI number and VPA."""
    return service.get_upi_info()


@router.post("/charge", response_model=PaymentOut, status_code=status.HTTP_201_CREATED)
def charge_payment(payload: PaymentChargeIn, db: Session = Depends(get_db)) -> PaymentOut:
    """Record a COD (PENDING) or UPI (PAID) payment for an order."""
    return service.charge_payment(payload, db)


@router.get("/order/{order_id}", response_model=PaymentOut)
def get_payment_by_order(order_id: int, db: Session = Depends(get_db)) -> PaymentOut:
    """Fetch the payment record for a given order ID."""
    return service.get_payment_by_order(order_id, db)

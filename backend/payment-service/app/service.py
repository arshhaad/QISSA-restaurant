"""Business logic layer for COD and UPI payments."""

import secrets

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Payment, PaymentMethod, PaymentStatus
from app.schemas import PaymentChargeIn, PaymentOut, UpiInfoOut


def get_upi_info() -> UpiInfoOut:
    """Return QISSA's merchant UPI number and VPA."""
    return UpiInfoOut(
        upi_number=settings.upi_number,
        upi_vpa=settings.upi_vpa,
        merchant_name=settings.upi_merchant_name,
    )


def charge_payment(payload: PaymentChargeIn, db: Session) -> PaymentOut:
    """Idempotently record a COD (PENDING) or UPI (PAID) payment for an order."""
    existing = db.query(Payment).filter(Payment.order_id == payload.order_id).first()
    if existing is not None:
        return PaymentOut.model_validate(existing)

    if payload.method == PaymentMethod.UPI:
        pay_status = PaymentStatus.PAID
        upi_vpa = settings.upi_vpa
        provider_ref = (
            payload.upi_ref.strip()
            if payload.upi_ref and payload.upi_ref.strip()
            else f"UPI-{secrets.token_hex(4).upper()}"
        )
    else:
        pay_status = PaymentStatus.PENDING
        upi_vpa = None
        provider_ref = f"COD-{secrets.token_hex(4).upper()}"

    payment = Payment(
        order_id=payload.order_id,
        order_number=payload.order_number.strip(),
        customer_phone=payload.customer_phone.strip(),
        amount=round(payload.amount, 2),
        method=payload.method,
        status=pay_status,
        upi_vpa=upi_vpa,
        provider_ref=provider_ref,
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return PaymentOut.model_validate(payment)


def get_payment_by_order(order_id: int, db: Session) -> PaymentOut:
    """Fetch the payment record for a given order ID."""
    payment = db.query(Payment).filter(Payment.order_id == order_id).first()
    if payment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    return PaymentOut.model_validate(payment)

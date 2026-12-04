"""Business logic layer for placing and tracking customer orders."""

from datetime import datetime, timezone

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app.config import settings
from app.events import publish_order_event_sync
from app.models import Order, OrderItem, OrderStatus
from app.schemas import OrderAssignIn, OrderCreateIn, OrderOut, OrderStatusUpdateIn

NOTIFICATION_SERVICE_URL = f"{settings.notification_service_url.rstrip('/')}/notifications"
DELIVERY_CREDIT_URL = (
    f"{settings.delivery_service_url.rstrip('/')}/delivery/internal/credit-commission"
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)

STATUS_MESSAGES = {
    OrderStatus.PENDING: ("Order Placed", "has been placed and is awaiting confirmation."),
    OrderStatus.PREPARING: ("Order Preparing", "is now being freshly prepared in our kitchen."),
    OrderStatus.READY: ("Order Ready", "is packed and ready for dispatch."),
    OrderStatus.ON_THE_WAY: ("Order On The Way", "is out for delivery and on the way to you."),
    OrderStatus.DELIVERED: ("Order Delivered", "has been delivered. Enjoy your meal!"),
    OrderStatus.CANCELLED: ("Order Cancelled", "has been cancelled."),
}

ALLOWED_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.PENDING: {OrderStatus.PREPARING, OrderStatus.CANCELLED},
    OrderStatus.PREPARING: {OrderStatus.READY, OrderStatus.CANCELLED},
    OrderStatus.READY: {OrderStatus.ON_THE_WAY, OrderStatus.PREPARING, OrderStatus.CANCELLED},
    OrderStatus.ON_THE_WAY: {
        OrderStatus.DELIVERED,
        OrderStatus.READY,
        OrderStatus.PREPARING,
        OrderStatus.CANCELLED,
    },
    OrderStatus.DELIVERED: set(),
    OrderStatus.CANCELLED: set(),
}


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=0.2, min=0.2, max=1.0),
    retry=retry_if_exception_type(httpx.HTTPError),
    reraise=True,
)
def _post_notification(payload: dict) -> None:
    """Send a notification payload with exponential backoff retries on transient HTTP failures."""
    res = httpx.post(NOTIFICATION_SERVICE_URL, json=payload, timeout=2.0)
    res.raise_for_status()


def _build_notification_payload(order: Order) -> dict:
    """Build standard notification + order event payload."""
    title, suffix = STATUS_MESSAGES.get(
        order.status,
        ("Order Updated", f"status updated to {order.status}."),
    )
    return {
        "customer_phone": order.customer_phone,
        "order_id": order.id,
        "order_number": order.order_number,
        "status": str(order.status),
        "title": title,
        "message": f"Your order {order.order_number} {suffix}",
        "agent_id": order.delivery_agent_id,
    }


def emit_notification(order: Order, routing_key: str | None = None) -> None:
    """Publish order event to RabbitMQ, falling back to HTTP notification-service."""
    payload = _build_notification_payload(order)
    event_key = routing_key or (
        "order.delivered" if order.status == OrderStatus.DELIVERED else "order.status_updated"
    )
    if publish_order_event_sync(event_key, payload):
        return

    try:
        _post_notification(payload)
    except httpx.HTTPError:
        pass


def create_order(payload: OrderCreateIn, db: Session) -> OrderOut:
    """Create a new customer order starting in PENDING status."""
    total_amount = round(sum(item.unit_price * item.quantity for item in payload.items), 2)
    next_num = (db.query(Order).count() or 0) + 1001
    order_number = f"QIS-{next_num}"

    order = Order(
        order_number=order_number,
        customer_phone=payload.customer_phone.strip(),
        customer_name=payload.customer_name.strip(),
        delivery_address=payload.delivery_address.strip(),
        total_amount=total_amount,
        status=OrderStatus.PENDING,
    )
    db.add(order)
    db.flush()

    for item in payload.items:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_name=item.dish_name.strip(),
                is_veg=item.is_veg,
                unit_price=item.unit_price,
                quantity=item.quantity,
            )
        )

    db.commit()
    db.refresh(order)
    emit_notification(order, routing_key="order.created")
    return OrderOut.model_validate(order)


def _emit_delivery_commission(order: Order) -> float:
    """Best-effort call to credit delivery commission when an assigned order is delivered."""
    if not order.delivery_agent_id:
        return 0.0
    try:
        res = httpx.post(
            DELIVERY_CREDIT_URL,
            json={
                "agent_id": order.delivery_agent_id,
                "order_id": order.id,
                "order_number": order.order_number,
            },
            timeout=2.0,
        )
        if res.status_code < 400:
            return float(res.json().get("earning", 0.0) or 0.0)
    except httpx.HTTPError:
        pass
    return 0.0


def list_orders(phone: str | None, db: Session, agent_id: int | None = None) -> list[OrderOut]:
    """List orders, optionally filtered by customer phone or assigned delivery agent."""
    query = db.query(Order).options(selectinload(Order.items))
    if phone:
        query = query.filter(Order.customer_phone == phone.strip())
    if agent_id is not None:
        query = query.filter(Order.delivery_agent_id == agent_id)
    orders = query.order_by(Order.id.desc()).all()
    return [OrderOut.model_validate(o) for o in orders]


def get_order(order_id: int, db: Session) -> OrderOut:
    """Fetch a single order by ID."""
    order = db.query(Order).options(selectinload(Order.items)).filter(Order.id == order_id).first()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    return OrderOut.model_validate(order)


def assign_order(order_id: int, payload: OrderAssignIn, db: Session) -> OrderOut:
    """Assign or reassign a delivery agent to an active order."""
    order = db.query(Order).options(selectinload(Order.items)).filter(Order.id == order_id).first()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.status in (OrderStatus.DELIVERED, OrderStatus.CANCELLED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot assign or reassign a completed or cancelled order.",
        )

    order.delivery_agent_id = payload.delivery_agent_id
    order.delivery_agent_name = (
        payload.delivery_agent_name.strip() if payload.delivery_agent_id else ""
    )
    order.delivery_agent_phone = (
        payload.delivery_agent_phone.strip() if payload.delivery_agent_id else ""
    )
    db.commit()
    db.refresh(order)
    return OrderOut.model_validate(order)


def update_order_status(order_id: int, payload: OrderStatusUpdateIn, db: Session) -> OrderOut:
    """Update an order's lifecycle status step-by-step and emit a customer notification."""
    order = db.query(Order).options(selectinload(Order.items)).filter(Order.id == order_id).first()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    current_status = OrderStatus(order.status)
    if payload.status == current_status:
        return OrderOut.model_validate(order)

    allowed = ALLOWED_TRANSITIONS.get(current_status, set())
    if payload.status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot change order status from {current_status.value} to {payload.status.value}.",
        )

    order.status = payload.status
    if payload.status == OrderStatus.DELIVERED:
        order.delivered_at = _utcnow()
        event_payload = _build_notification_payload(order)
        if publish_order_event_sync("order.delivered", event_payload):
            db.commit()
            db.refresh(order)
            return OrderOut.model_validate(order)

        earning = _emit_delivery_commission(order)
        if earning > 0:
            order.delivery_earning = earning
    elif payload.status == OrderStatus.CANCELLED:
        order.cancelled_at = _utcnow()
        order.cancelled_by = (payload.cancelled_by or "ADMIN").strip().upper()
        order.cancellation_reason = (payload.cancellation_reason or "Cancelled by Admin").strip()

    db.commit()
    db.refresh(order)
    emit_notification(order)
    return OrderOut.model_validate(order)

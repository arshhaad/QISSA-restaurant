"""API routes for placing and tracking customer orders."""

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app import service
from app.database import get_db
from app.schemas import OrderAssignIn, OrderCreateIn, OrderOut, OrderStatusUpdateIn

router = APIRouter(prefix="/orders", tags=["orders"])


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def create_order(payload: OrderCreateIn, db: Session = Depends(get_db)) -> OrderOut:
    """Create a new customer order starting in PENDING status."""
    return service.create_order(payload, db)


@router.get("", response_model=list[OrderOut])
def list_orders(
    phone: str | None = Query(default=None, description="Filter orders by customer phone"),
    agent_id: int | None = Query(default=None, description="Filter orders by assigned delivery agent"),
    db: Session = Depends(get_db),
) -> list[OrderOut]:
    """List orders, optionally filtered by customer phone or delivery agent, newest first."""
    return service.list_orders(phone, db, agent_id=agent_id)


@router.get("/{order_id}", response_model=OrderOut)
def get_order(order_id: int, db: Session = Depends(get_db)) -> OrderOut:
    """Fetch a single order by ID."""
    return service.get_order(order_id, db)


@router.patch("/{order_id}/assign", response_model=OrderOut)
def assign_order(
    order_id: int,
    payload: OrderAssignIn,
    db: Session = Depends(get_db),
) -> OrderOut:
    """Assign or reassign a delivery agent to an order."""
    return service.assign_order(order_id, payload, db)


@router.patch("/{order_id}/status", response_model=OrderOut)
def update_order_status(
    order_id: int,
    payload: OrderStatusUpdateIn,
    db: Session = Depends(get_db),
) -> OrderOut:
    """Update an order's lifecycle status."""
    return service.update_order_status(order_id, payload, db)

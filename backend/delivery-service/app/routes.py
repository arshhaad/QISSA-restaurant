"""API routes for delivery agent management, wallet, reviews, and /agent portal."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app import service
from app.database import get_db
from app.models import DeliveryAgent
from app.schemas import (
    AgentCreateIn,
    AgentDetailOut,
    AgentOtpRequestIn,
    AgentOtpRequestOut,
    AgentOtpVerifyIn,
    AgentPatchIn,
    AgentReviewCreateIn,
    AgentReviewOut,
    AgentSummaryOut,
    AgentTokenOut,
    AgentWalletTxIn,
    AgentWalletTxOut,
    InternalCommissionIn,
)

router = APIRouter(prefix="/delivery", tags=["delivery"])
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_agent(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> DeliveryAgent:
    """Resolve authenticated DeliveryAgent from Bearer JWT."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token.",
        )
    return service.resolve_agent_from_token(credentials.credentials, db)


# ---- Admin & Shared Agent Management ----

@router.get("/agents", response_model=list[AgentSummaryOut])
def list_agents(db: Session = Depends(get_db)) -> list[AgentSummaryOut]:
    """List all delivery agents with performance and wallet summaries."""
    return service.list_agents(db)


@router.post("/agents", response_model=AgentSummaryOut, status_code=status.HTTP_201_CREATED)
def create_agent(payload: AgentCreateIn, db: Session = Depends(get_db)) -> AgentSummaryOut:
    """Register a new delivery agent."""
    return service.create_agent(payload, db)


@router.get("/agents/{agent_id}", response_model=AgentDetailOut)
def get_agent_detail(agent_id: int, db: Session = Depends(get_db)) -> AgentDetailOut:
    """Get full delivery agent profile, orders, wallet ledger, and reviews."""
    return service.get_agent_detail(agent_id, db)


@router.patch("/agents/{agent_id}", response_model=AgentSummaryOut)
def patch_agent(
    agent_id: int,
    payload: AgentPatchIn,
    db: Session = Depends(get_db),
) -> AgentSummaryOut:
    """Update agent profile, block status, active status, or availability."""
    return service.patch_agent(agent_id, payload, db)


@router.delete("/agents/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_agent(agent_id: int, db: Session = Depends(get_db)) -> None:
    """Remove a delivery agent account."""
    service.delete_agent(agent_id, db)


@router.post(
    "/agents/{agent_id}/wallet/transactions",
    response_model=AgentWalletTxOut,
    status_code=status.HTTP_201_CREATED,
)
def add_wallet_transaction(
    agent_id: int,
    payload: AgentWalletTxIn,
    db: Session = Depends(get_db),
) -> AgentWalletTxOut:
    """Record a wallet adjustment or payout for an agent."""
    return service.record_wallet_transaction(agent_id, payload, db)


@router.post("/internal/credit-commission")
def credit_commission(
    payload: InternalCommissionIn,
    db: Session = Depends(get_db),
) -> dict:
    """Idempotently credit delivery commission when an order is delivered."""
    return service.credit_delivery_commission(payload, db)


# ---- Delivery Agent Reviews ----

@router.get("/reviews", response_model=list[AgentReviewOut])
def list_reviews(
    agent_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[AgentReviewOut]:
    """List delivery agent reviews, optionally filtered by agent ID."""
    return service.list_reviews(agent_id, db)


@router.get("/reviews/order/{order_id}", response_model=AgentReviewOut)
def get_review_by_order(order_id: int, db: Session = Depends(get_db)) -> AgentReviewOut:
    """Fetch existing agent review for a specific order."""
    return service.get_review_by_order(order_id, db)


@router.post("/reviews", response_model=AgentReviewOut, status_code=status.HTTP_201_CREATED)
def create_review(
    payload: AgentReviewCreateIn,
    db: Session = Depends(get_db),
) -> AgentReviewOut:
    """Submit a 1-5 star customer review for a delivered order's delivery agent."""
    return service.create_review(payload, db)


# ---- Delivery Agent Portal (/agent) ----

@router.post("/portal/request-otp", response_model=AgentOtpRequestOut)
def request_agent_otp(
    payload: AgentOtpRequestIn,
    db: Session = Depends(get_db),
) -> AgentOtpRequestOut:
    """Request an OTP to sign into the /agent portal."""
    return service.request_agent_otp(payload, db)


@router.post("/portal/verify-otp", response_model=AgentTokenOut)
def verify_agent_otp(
    payload: AgentOtpVerifyIn,
    db: Session = Depends(get_db),
) -> AgentTokenOut:
    """Verify agent OTP and issue a portal JWT."""
    return service.verify_agent_otp(payload, db)


@router.get("/portal/me", response_model=AgentDetailOut)
def get_portal_me(
    agent: DeliveryAgent = Depends(get_current_agent),
    db: Session = Depends(get_db),
) -> AgentDetailOut:
    """Return full dashboard data for the signed-in delivery agent."""
    return service.get_agent_detail(agent.id, db)


@router.patch("/portal/availability", response_model=AgentSummaryOut)
def update_portal_availability(
    is_available: bool = Query(...),
    agent: DeliveryAgent = Depends(get_current_agent),
    db: Session = Depends(get_db),
) -> AgentSummaryOut:
    """Toggle online/available status for the signed-in agent."""
    return service.patch_agent(agent.id, AgentPatchIn(is_available=is_available), db)


@router.post("/portal/orders/{order_id}/deliver")
def mark_order_delivered_by_agent(
    order_id: int,
    agent: DeliveryAgent = Depends(get_current_agent),
    db: Session = Depends(get_db),
) -> dict:
    """Allow an agent to advance an assigned ON_THE_WAY order to DELIVERED."""
    return service.agent_deliver_order(agent, order_id, db)

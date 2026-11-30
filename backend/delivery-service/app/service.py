"""Business logic layer for delivery agents, wallets, performance, portal auth, and reviews."""

import secrets
from datetime import datetime, timedelta, timezone

import httpx
import jwt
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.models import (
    AgentActivityLog,
    AgentOtpRecord,
    AgentReview,
    AgentWalletTransaction,
    DeliveryAgent,
    WalletTxType,
)
from app.schemas import (
    AgentCreateIn,
    AgentDetailOut,
    AgentOtpRequestIn,
    AgentOtpRequestOut,
    AgentOtpVerifyIn,
    AgentPatchIn,
    AgentPerformanceOut,
    AgentReviewCreateIn,
    AgentReviewOut,
    AgentSummaryOut,
    AgentTokenOut,
    AgentWalletTxIn,
    AgentWalletTxOut,
    InternalCommissionIn,
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _today_key(dt: datetime | None = None) -> str:
    target = dt or _utcnow()
    return target.astimezone(timezone.utc).strftime("%Y-%m-%d")


def _record_agent_activity(agent: DeliveryAgent, db: Session) -> None:
    """Mark today as an active working day for the agent if not already logged."""
    now = _utcnow()
    day_key = _today_key(now)
    existing = (
        db.query(AgentActivityLog)
        .filter(AgentActivityLog.agent_id == agent.id, AgentActivityLog.work_date == day_key)
        .first()
    )
    if existing is None:
        db.add(AgentActivityLog(agent_id=agent.id, work_date=day_key))
    agent.last_active_date = now


def _fetch_orders_for_agent(agent_id: int | None = None) -> list[dict]:
    """Fetch orders from order-service, returning [] if temporarily unavailable."""
    base = f"{settings.order_service_url.rstrip('/')}/orders"
    params = {"agent_id": agent_id} if agent_id is not None else None
    try:
        res = httpx.get(base, params=params, timeout=3.0)
        if res.status_code == 200:
            data = res.json()
            return data if isinstance(data, list) else []
    except httpx.HTTPError:
        pass
    return []


def _fetch_single_order(order_id: int) -> dict | None:
    base = f"{settings.order_service_url.rstrip('/')}/orders/{order_id}"
    try:
        res = httpx.get(base, timeout=3.0)
        if res.status_code == 200:
            return res.json()
    except httpx.HTTPError:
        pass
    return None


def _build_performance(agent: DeliveryAgent, agent_orders: list[dict]) -> AgentPerformanceOut:
    now = _utcnow()
    joining = _as_utc(agent.joining_date)
    total_joined_days = max(1, (now.date() - joining.date()).days + 1)
    active_days = len(agent.activity_logs)
    inactive_days = max(0, total_joined_days - active_days)

    today_str = _today_key(now)
    total_deliveries = sum(1 for o in agent_orders if o.get("status") == "DELIVERED")
    total_cancelled = sum(1 for o in agent_orders if o.get("status") == "CANCELLED")
    assigned_active = sum(
        1 for o in agent_orders if o.get("status") not in ("DELIVERED", "CANCELLED")
    )
    today_assigned = sum(
        1
        for o in agent_orders
        if str(o.get("created_at", "")).startswith(today_str)
        or str(o.get("delivered_at", "")).startswith(today_str)
    )
    today_completed = sum(
        1
        for o in agent_orders
        if o.get("status") == "DELIVERED"
        and (
            str(o.get("delivered_at") or o.get("created_at") or "").startswith(today_str)
        )
    )

    reviews = agent.reviews or []
    avg_rating = (
        round(sum(r.rating for r in reviews) / len(reviews), 1) if reviews else None
    )

    return AgentPerformanceOut(
        joining_date=agent.joining_date,
        total_joined_days=total_joined_days,
        active_days=active_days,
        inactive_days=inactive_days,
        last_active_date=agent.last_active_date,
        total_deliveries=total_deliveries,
        total_cancelled=total_cancelled,
        assigned_active_orders=assigned_active,
        today_assigned_orders=today_assigned,
        today_completed_orders=today_completed,
        average_rating=avg_rating,
        review_count=len(reviews),
    )


def _to_summary(agent: DeliveryAgent, agent_orders: list[dict]) -> AgentSummaryOut:
    return AgentSummaryOut(
        id=agent.id,
        name=agent.name,
        phone_number=agent.phone_number,
        vehicle_info=agent.vehicle_info,
        notes=agent.notes,
        is_active=agent.is_active,
        is_blocked=agent.is_blocked,
        is_available=agent.is_available,
        commission_per_order=round(agent.commission_per_order, 2),
        wallet_balance=round(agent.wallet_balance, 2),
        total_earnings=round(agent.total_earnings, 2),
        total_payouts=round(agent.total_payouts, 2),
        joining_date=agent.joining_date,
        last_active_date=agent.last_active_date,
        created_at=agent.created_at,
        performance=_build_performance(agent, agent_orders),
    )


def _load_agent_or_404(agent_id: int, db: Session) -> DeliveryAgent:
    agent = (
        db.query(DeliveryAgent)
        .options(
            selectinload(DeliveryAgent.transactions),
            selectinload(DeliveryAgent.activity_logs),
            selectinload(DeliveryAgent.reviews),
        )
        .filter(DeliveryAgent.id == agent_id)
        .first()
    )
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Delivery agent not found.")
    return agent


def list_agents(db: Session) -> list[AgentSummaryOut]:
    """List all registered delivery agents with live performance and wallet stats."""
    agents = (
        db.query(DeliveryAgent)
        .options(
            selectinload(DeliveryAgent.activity_logs),
            selectinload(DeliveryAgent.reviews),
        )
        .order_by(DeliveryAgent.id.desc())
        .all()
    )
    all_orders = _fetch_orders_for_agent(None)
    orders_by_agent: dict[int, list[dict]] = {}
    for o in all_orders:
        aid = o.get("delivery_agent_id")
        if aid is not None:
            orders_by_agent.setdefault(int(aid), []).append(o)

    return [_to_summary(agent, orders_by_agent.get(agent.id, [])) for agent in agents]


def create_agent(payload: AgentCreateIn, db: Session) -> AgentSummaryOut:
    """Register a new delivery agent with duplicate phone validation."""
    existing = (
        db.query(DeliveryAgent)
        .filter(DeliveryAgent.phone_number == payload.phone_number)
        .first()
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Delivery agent with phone {payload.phone_number} already exists.",
        )

    joined = payload.joining_date or _utcnow()
    agent = DeliveryAgent(
        name=payload.name.strip(),
        phone_number=payload.phone_number,
        vehicle_info=payload.vehicle_info.strip(),
        notes=payload.notes.strip(),
        commission_per_order=round(payload.commission_per_order, 2),
        joining_date=joined,
        is_active=True,
        is_blocked=False,
        is_available=True,
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)
    loaded = _load_agent_or_404(agent.id, db)
    return _to_summary(loaded, [])


def get_agent_detail(agent_id: int, db: Session) -> AgentDetailOut:
    """Return full agent profile, orders, wallet ledger, reviews, and performance."""
    agent = _load_agent_or_404(agent_id, db)
    agent_orders = _fetch_orders_for_agent(agent.id)
    summary = _to_summary(agent, agent_orders)
    reviews = [
        AgentReviewOut(
            id=r.id,
            agent_id=r.agent_id,
            agent_name=agent.name,
            order_id=r.order_id,
            order_number=r.order_number,
            customer_phone=r.customer_phone,
            customer_name=r.customer_name,
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at,
        )
        for r in agent.reviews
    ]
    return AgentDetailOut(
        agent=summary,
        orders=agent_orders,
        transactions=[AgentWalletTxOut.model_validate(tx) for tx in agent.transactions],
        reviews=reviews,
    )


def patch_agent(agent_id: int, payload: AgentPatchIn, db: Session) -> AgentSummaryOut:
    """Edit agent info, active/inactive, block/unblock, or availability."""
    agent = _load_agent_or_404(agent_id, db)

    if payload.phone_number is not None and payload.phone_number != agent.phone_number:
        dup = (
            db.query(DeliveryAgent)
            .filter(
                DeliveryAgent.phone_number == payload.phone_number,
                DeliveryAgent.id != agent_id,
            )
            .first()
        )
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another agent already uses this phone number.",
            )
        agent.phone_number = payload.phone_number

    if payload.name is not None:
        agent.name = payload.name.strip()
    if payload.vehicle_info is not None:
        agent.vehicle_info = payload.vehicle_info.strip()
    if payload.notes is not None:
        agent.notes = payload.notes.strip()
    if payload.commission_per_order is not None:
        agent.commission_per_order = round(payload.commission_per_order, 2)
    if payload.is_active is not None:
        agent.is_active = payload.is_active
        if not payload.is_active:
            agent.is_available = False
    if payload.is_blocked is not None:
        agent.is_blocked = payload.is_blocked
        if payload.is_blocked:
            agent.is_available = False
    if payload.is_available is not None:
        if payload.is_available and (agent.is_blocked or not agent.is_active):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Blocked or inactive agents cannot go online.",
            )
        agent.is_available = payload.is_available
        if payload.is_available:
            _record_agent_activity(agent, db)

    db.commit()
    loaded = _load_agent_or_404(agent.id, db)
    return _to_summary(loaded, _fetch_orders_for_agent(agent.id))


def delete_agent(agent_id: int, db: Session) -> None:
    """Remove a delivery agent account."""
    agent = db.get(DeliveryAgent, agent_id)
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Delivery agent not found.")
    db.delete(agent)
    db.commit()


def record_wallet_transaction(
    agent_id: int,
    payload: AgentWalletTxIn,
    db: Session,
) -> AgentWalletTxOut:
    """Add an admin wallet adjustment or payout transaction for an agent."""
    agent = _load_agent_or_404(agent_id, db)

    if payload.tx_type == WalletTxType.PAYOUT:
        payout_amt = abs(round(payload.amount, 2))
        if payout_amt > agent.wallet_balance:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Payout ₹{payout_amt:.2f} exceeds wallet balance ₹{agent.wallet_balance:.2f}.",
            )
        signed_amount = -payout_amt
        agent.wallet_balance = round(agent.wallet_balance - payout_amt, 2)
        agent.total_payouts = round(agent.total_payouts + payout_amt, 2)
        desc = payload.description.strip() or f"Payout settled (₹{payout_amt:.2f})"
    else:
        signed_amount = round(payload.amount, 2)
        agent.wallet_balance = round(agent.wallet_balance + signed_amount, 2)
        if signed_amount > 0:
            agent.total_earnings = round(agent.total_earnings + signed_amount, 2)
        desc = payload.description.strip() or f"Admin adjustment ({signed_amount:+.2f})"

    tx = AgentWalletTransaction(
        agent_id=agent.id,
        tx_type=payload.tx_type.value,
        amount=signed_amount,
        description=desc,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return AgentWalletTxOut.model_validate(tx)


def credit_delivery_commission(payload: InternalCommissionIn, db: Session) -> dict:
    """Idempotently credit delivery commission to the assigned agent upon delivery."""
    agent = _load_agent_or_404(payload.agent_id, db)
    existing = (
        db.query(AgentWalletTransaction)
        .filter(
            AgentWalletTransaction.agent_id == agent.id,
            AgentWalletTransaction.tx_type == WalletTxType.COMMISSION.value,
            AgentWalletTransaction.order_id == payload.order_id,
        )
        .first()
    )
    if existing is not None:
        return {"credited": False, "earning": existing.amount}

    earning = round(agent.commission_per_order, 2)
    agent.wallet_balance = round(agent.wallet_balance + earning, 2)
    agent.total_earnings = round(agent.total_earnings + earning, 2)
    _record_agent_activity(agent, db)

    tx = AgentWalletTransaction(
        agent_id=agent.id,
        tx_type=WalletTxType.COMMISSION.value,
        amount=earning,
        order_id=payload.order_id,
        order_number=payload.order_number,
        description=f"Delivery commission for {payload.order_number or f'Order #{payload.order_id}'}",
    )
    db.add(tx)
    db.commit()
    return {"credited": True, "earning": earning}


def create_review(payload: AgentReviewCreateIn, db: Session) -> AgentReviewOut:
    """Create a 1-5 star customer review for an order's delivery agent (once per delivered order)."""
    existing = db.query(AgentReview).filter(AgentReview.order_id == payload.order_id).first()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already reviewed the delivery agent for this order.",
        )

    order = _fetch_single_order(payload.order_id)
    if order is not None:
        if order.get("status") != "DELIVERED":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Delivery agent can only be reviewed after the order is delivered.",
            )
        agent_id = order.get("delivery_agent_id") or payload.agent_id
        order_number = order.get("order_number") or payload.order_number
    else:
        agent_id = payload.agent_id
        order_number = payload.order_number

    if not agent_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No delivery agent is assigned to this order.",
        )

    agent = db.get(DeliveryAgent, int(agent_id))
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Delivery agent not found.")

    review = AgentReview(
        agent_id=agent.id,
        order_id=payload.order_id,
        order_number=order_number.strip(),
        customer_phone=payload.customer_phone.strip(),
        customer_name=payload.customer_name.strip(),
        rating=payload.rating,
        comment=payload.comment.strip(),
    )
    db.add(review)
    db.commit()
    db.refresh(review)

    return AgentReviewOut(
        id=review.id,
        agent_id=review.agent_id,
        agent_name=agent.name,
        order_id=review.order_id,
        order_number=review.order_number,
        customer_phone=review.customer_phone,
        customer_name=review.customer_name,
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at,
    )


def get_review_by_order(order_id: int, db: Session) -> AgentReviewOut | None:
    """Return the existing agent review for a specific order, if any."""
    review = db.query(AgentReview).filter(AgentReview.order_id == order_id).first()
    if review is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No review for this order.")
    agent = db.get(DeliveryAgent, review.agent_id)
    return AgentReviewOut(
        id=review.id,
        agent_id=review.agent_id,
        agent_name=agent.name if agent else "",
        order_id=review.order_id,
        order_number=review.order_number,
        customer_phone=review.customer_phone,
        customer_name=review.customer_name,
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at,
    )


def list_reviews(agent_id: int | None, db: Session) -> list[AgentReviewOut]:
    """List delivery agent reviews, optionally filtered by agent."""
    query = db.query(AgentReview)
    if agent_id is not None:
        query = query.filter(AgentReview.agent_id == agent_id)
    reviews = query.order_by(AgentReview.id.desc()).all()
    agents_map = {a.id: a.name for a in db.query(DeliveryAgent).all()}
    return [
        AgentReviewOut(
            id=r.id,
            agent_id=r.agent_id,
            agent_name=agents_map.get(r.agent_id, ""),
            order_id=r.order_id,
            order_number=r.order_number,
            customer_phone=r.customer_phone,
            customer_name=r.customer_name,
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at,
        )
        for r in reviews
    ]


def request_agent_otp(payload: AgentOtpRequestIn, db: Session) -> AgentOtpRequestOut:
    """Issue a 6-digit login OTP for an active, unblocked registered delivery agent."""
    agent = (
        db.query(DeliveryAgent)
        .filter(DeliveryAgent.phone_number == payload.phone_number)
        .first()
    )
    if agent is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Phone number is not registered as a QISSA delivery agent. Ask Admin to add you first.",
        )
    if agent.is_blocked:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your delivery agent account is blocked by QISSA Admin.",
        )
    if not agent.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your delivery agent account is currently inactive.",
        )

    db.query(AgentOtpRecord).filter(
        AgentOtpRecord.phone_number == payload.phone_number,
        AgentOtpRecord.used.is_(False),
    ).update({"used": True})

    otp_code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = _utcnow() + timedelta(minutes=settings.otp_expire_minutes)
    db.add(AgentOtpRecord(phone_number=payload.phone_number, otp_code=otp_code, expires_at=expires_at))
    db.commit()

    return AgentOtpRequestOut(
        phone_number=payload.phone_number,
        agent_name=agent.name,
        message="OTP sent to your registered delivery agent mobile number.",
        expires_in_seconds=settings.otp_expire_minutes * 60,
        dev_otp=otp_code if settings.dev_return_otp else None,
    )


def verify_agent_otp(payload: AgentOtpVerifyIn, db: Session) -> AgentTokenOut:
    """Verify agent OTP, mark today active, and return JWT session."""
    agent = (
        db.query(DeliveryAgent)
        .filter(DeliveryAgent.phone_number == payload.phone_number)
        .first()
    )
    if agent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Delivery agent not found.")
    if agent.is_blocked or not agent.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your delivery agent account is blocked or inactive.",
        )

    record = (
        db.query(AgentOtpRecord)
        .filter(
            AgentOtpRecord.phone_number == payload.phone_number,
            AgentOtpRecord.used.is_(False),
        )
        .order_by(AgentOtpRecord.id.desc())
        .first()
    )
    if record is None or _as_utc(record.expires_at) < _utcnow():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="OTP expired or missing.")
    if not secrets.compare_digest(record.otp_code, payload.otp):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect OTP.")

    record.used = True
    _record_agent_activity(agent, db)
    db.commit()

    now = _utcnow()
    token = jwt.encode(
        {
            "sub": str(agent.id),
            "phone_number": agent.phone_number,
            "role": "delivery_agent",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(minutes=settings.access_token_expire_minutes)).timestamp()),
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    detail = get_agent_detail(agent.id, db)
    return AgentTokenOut(access_token=token, agent=detail.agent)


def resolve_agent_from_token(token: str, db: Session) -> DeliveryAgent:
    """Decode an agent JWT and return the active DeliveryAgent."""
    try:
        claims = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        if claims.get("role") != "delivery_agent":
            raise ValueError("Invalid role")
        agent_id = int(claims["sub"])
    except (jwt.PyJWTError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired agent session.",
        ) from exc

    agent = _load_agent_or_404(agent_id, db)
    if agent.is_blocked or not agent.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Agent account is blocked or inactive.",
        )
    return agent


def agent_deliver_order(agent: DeliveryAgent, order_id: int, db: Session) -> dict:
    """Mark an ON_THE_WAY order assigned to this agent as DELIVERED and credit commission."""
    order = _fetch_single_order(order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.get("delivery_agent_id") != agent.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This order is not assigned to you.",
        )
    if order.get("status") != "ON_THE_WAY":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only ON_THE_WAY orders can be marked delivered (current: {order.get('status')}).",
        )

    patch_url = f"{settings.order_service_url.rstrip('/')}/orders/{order_id}/status"
    try:
        res = httpx.patch(patch_url, json={"status": "DELIVERED"}, timeout=5.0)
        if res.status_code >= 400:
            raise HTTPException(
                status_code=res.status_code,
                detail=res.json().get("detail", "Failed to update order status."),
            )
        updated_order = res.json()
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Order service unavailable: {exc}",
        ) from exc

    # Ensure commission is credited even if order-service internal hook wasn't reached
    credit = credit_delivery_commission(
        InternalCommissionIn(
            agent_id=agent.id,
            order_id=order_id,
            order_number=updated_order.get("order_number", ""),
        ),
        db,
    )
    return {"order": updated_order, "commission": credit}

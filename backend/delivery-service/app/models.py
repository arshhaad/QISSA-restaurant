"""ORM models for delivery agents, wallet ledger, activity days, OTPs, and reviews."""

from datetime import datetime, timezone
from enum import StrEnum

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class WalletTxType(StrEnum):
    """Supported agent wallet transaction types."""

    COMMISSION = "COMMISSION"
    ADJUSTMENT = "ADJUSTMENT"
    PAYOUT = "PAYOUT"


class DeliveryAgent(Base):
    """Registered delivery agent account managed by QISSA Admin."""

    __tablename__ = "delivery_agents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone_number: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    vehicle_info: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    notes: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_blocked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_available: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    commission_per_order: Mapped[float] = mapped_column(Float, default=40.0, nullable=False)
    wallet_balance: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_earnings: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    total_payouts: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    joining_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)
    last_active_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    transactions: Mapped[list["AgentWalletTransaction"]] = relationship(
        back_populates="agent",
        cascade="all, delete-orphan",
        order_by="AgentWalletTransaction.id.desc()",
    )
    activity_logs: Mapped[list["AgentActivityLog"]] = relationship(
        back_populates="agent",
        cascade="all, delete-orphan",
        order_by="AgentActivityLog.work_date.desc()",
    )
    reviews: Mapped[list["AgentReview"]] = relationship(
        back_populates="agent",
        cascade="all, delete-orphan",
        order_by="AgentReview.id.desc()",
    )


class AgentActivityLog(Base):
    """Tracks distinct calendar days (YYYY-MM-DD) an agent was active."""

    __tablename__ = "agent_activity_logs"
    __table_args__ = (UniqueConstraint("agent_id", "work_date", name="uq_agent_work_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    agent_id: Mapped[int] = mapped_column(
        ForeignKey("delivery_agents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    work_date: Mapped[str] = mapped_column(String(10), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    agent: Mapped[DeliveryAgent] = relationship(back_populates="activity_logs")


class AgentWalletTransaction(Base):
    """Ledger entry for commissions, admin adjustments, and payouts."""

    __tablename__ = "agent_wallet_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    agent_id: Mapped[int] = mapped_column(
        ForeignKey("delivery_agents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    tx_type: Mapped[str] = mapped_column(String(20), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    order_id: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    order_number: Mapped[str] = mapped_column(String(30), default="", nullable=False)
    description: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    agent: Mapped[DeliveryAgent] = relationship(back_populates="transactions")


class AgentReview(Base):
    """Customer rating and comment for a delivered order's delivery agent."""

    __tablename__ = "agent_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    agent_id: Mapped[int] = mapped_column(
        ForeignKey("delivery_agents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    order_id: Mapped[int] = mapped_column(Integer, unique=True, index=True, nullable=False)
    order_number: Mapped[str] = mapped_column(String(30), default="", nullable=False)
    customer_phone: Mapped[str] = mapped_column(String(20), nullable=False)
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    agent: Mapped[DeliveryAgent] = relationship(back_populates="reviews")


class AgentOtpRecord(Base):
    """Short-lived OTP record for delivery agent login on /agent."""

    __tablename__ = "agent_otp_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    phone_number: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    otp_code: Mapped[str] = mapped_column(String(6), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

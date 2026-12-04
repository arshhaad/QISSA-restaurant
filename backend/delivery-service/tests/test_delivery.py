"""Tests for QISSA Delivery Agent Management, Wallet, Portal OTP, and Customer Reviews."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import service
from app.database import Base, get_db
from app.main import app


@pytest.fixture()
def client():
    """Provide a FastAPI TestClient backed by an isolated in-memory SQLite DB."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_agent_crud_duplicate_phone_and_wallet(client: TestClient, monkeypatch):
    monkeypatch.setattr(service, "_fetch_orders_for_agent", lambda agent_id=None: [])

    res = client.post(
        "/delivery/agents",
        json={
            "name": "Rafi K",
            "phone_number": "9876543210",
            "vehicle_info": "KL-07 Bike",
            "commission_per_order": 50,
        },
    )
    assert res.status_code == 201
    agent = res.json()
    assert agent["phone_number"] == "+919876543210"
    assert agent["is_active"] is True
    assert agent["is_blocked"] is False

    # Duplicate phone rejected
    dup = client.post(
        "/delivery/agents",
        json={"name": "Duplicate", "phone_number": "+91 98765 43210"},
    )
    assert dup.status_code == 409

    # Credit commission idempotently
    c1 = client.post(
        "/delivery/internal/credit-commission",
        json={"agent_id": agent["id"], "order_id": 10, "order_number": "QIS-1010"},
    )
    assert c1.status_code == 200
    assert c1.json() == {"credited": True, "earning": 50.0}

    c2 = client.post(
        "/delivery/internal/credit-commission",
        json={"agent_id": agent["id"], "order_id": 10, "order_number": "QIS-1010"},
    )
    assert c2.json()["credited"] is False

    # Wallet adjustment & payout
    adj = client.post(
        f"/delivery/agents/{agent['id']}/wallet/transactions",
        json={"tx_type": "ADJUSTMENT", "amount": 25, "description": "Rain bonus"},
    )
    assert adj.status_code == 201

    payout = client.post(
        f"/delivery/agents/{agent['id']}/wallet/transactions",
        json={"tx_type": "PAYOUT", "amount": 40, "description": "UPI payout"},
    )
    assert payout.status_code == 201

    detail = client.get(f"/delivery/agents/{agent['id']}").json()
    assert detail["agent"]["wallet_balance"] == 35.0
    assert detail["agent"]["total_earnings"] == 75.0
    assert detail["agent"]["total_payouts"] == 40.0
    assert detail["agent"]["performance"]["active_days"] == 1


def test_agent_portal_otp_deliver_and_customer_review(client: TestClient, monkeypatch):
    monkeypatch.setattr(service, "_fetch_orders_for_agent", lambda agent_id=None: [])

    agent = client.post(
        "/delivery/agents",
        json={"name": "Salman", "phone_number": "9946150870"},
    ).json()

    # Block stops OTP login
    client.patch(f"/delivery/agents/{agent['id']}", json={"is_blocked": True})
    blocked_otp = client.post("/delivery/portal/request-otp", json={"phone_number": "9946150870"})
    assert blocked_otp.status_code == 403

    # Unblock allows OTP login
    client.patch(f"/delivery/agents/{agent['id']}", json={"is_blocked": False})
    otp_res = client.post("/delivery/portal/request-otp", json={"phone_number": "9946150870"})
    assert otp_res.status_code == 200
    dev_otp = otp_res.json()["dev_otp"]

    verify_res = client.post(
        "/delivery/portal/verify-otp",
        json={"phone_number": "+919946150870", "otp": dev_otp},
    )
    assert verify_res.status_code == 200
    token = verify_res.json()["access_token"]

    # Toggle availability
    avail_res = client.patch(
        "/delivery/portal/availability",
        params={"is_available": "false"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert avail_res.status_code == 200
    assert avail_res.json()["is_available"] is False

    # Review only allowed after DELIVERED and once per order
    monkeypatch.setattr(
        service,
        "_fetch_single_order",
        lambda order_id: {
            "id": order_id,
            "order_number": "QIS-1099",
            "status": "ON_THE_WAY",
            "delivery_agent_id": agent["id"],
        },
    )
    not_delivered = client.post(
        "/delivery/reviews",
        json={
            "order_id": 99,
            "customer_phone": "+919876543210",
            "customer_name": "Arsh",
            "rating": 5,
            "comment": "Fast",
        },
    )
    assert not_delivered.status_code == 400

    monkeypatch.setattr(
        service,
        "_fetch_single_order",
        lambda order_id: {
            "id": order_id,
            "order_number": "QIS-1099",
            "status": "DELIVERED",
            "delivery_agent_id": agent["id"],
        },
    )
    review_ok = client.post(
        "/delivery/reviews",
        json={
            "order_id": 99,
            "customer_phone": "+919876543210",
            "customer_name": "Arsh",
            "rating": 5,
            "comment": "Very polite and fast delivery!",
        },
    )
    assert review_ok.status_code == 201
    assert review_ok.json()["agent_name"] == "Salman"

    # Duplicate review for same order rejected
    dup_review = client.post(
        "/delivery/reviews",
        json={
            "order_id": 99,
            "customer_phone": "+919876543210",
            "customer_name": "Arsh",
            "rating": 4,
            "comment": "Another review",
        },
    )
    assert dup_review.status_code == 409


def test_rabbitmq_delivered_event_consumer_credits_commission_idempotently(monkeypatch):
    import json
    from app import consumer
    from app.schemas import AgentCreateIn

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    monkeypatch.setattr(consumer, "SessionLocal", TestingSessionLocal)

    db = TestingSessionLocal()
    try:
        created = service.create_agent(
            AgentCreateIn(
                name="Zaid",
                phone_number="9876501234",
                commission_per_order=45.0,
            ),
            db,
        )
        agent_id = created.id
    finally:
        db.close()

    raw_event = json.dumps(
        {
            "agent_id": agent_id,
            "order_id": 501,
            "order_number": "QIS-1501",
            "status": "DELIVERED",
        }
    ).encode("utf-8")

    first = consumer.process_delivered_event(raw_event)
    second = consumer.process_delivered_event(raw_event)
    assert first == {"credited": True, "earning": 45.0}
    assert second == {"credited": False, "earning": 45.0}

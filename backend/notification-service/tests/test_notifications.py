"""Tests for customer order notifications."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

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


def test_create_list_and_mark_read(client: TestClient):
    res1 = client.post(
        "/notifications",
        json={
            "customer_phone": "+919876543210",
            "order_id": 1,
            "order_number": "QIS-1001",
            "status": "PENDING",
            "title": "Order Placed",
            "message": "Your order QIS-1001 has been placed.",
        },
    )
    assert res1.status_code == 201
    n1 = res1.json()
    assert n1["is_read"] is False

    res2 = client.post(
        "/notifications",
        json={
            "customer_phone": "+919876543210",
            "order_id": 1,
            "order_number": "QIS-1001",
            "status": "ON_THE_WAY",
            "title": "Order On The Way",
            "message": "Your order QIS-1001 is on the way.",
        },
    )
    assert res2.status_code == 201

    list_res = client.get("/notifications", params={"phone": "+919876543210"})
    assert list_res.status_code == 200
    items = list_res.json()
    assert len(items) == 2
    assert items[0]["status"] == "ON_THE_WAY"

    # Mark one read
    read_res = client.patch(f"/notifications/{n1['id']}/read")
    assert read_res.status_code == 200
    assert read_res.json()["is_read"] is True

    # Mark remaining all read
    all_res = client.post("/notifications/mark-all-read", params={"phone": "+919876543210"})
    assert all_res.status_code == 200
    assert all_res.json()["marked_read"] == 1


def test_rabbitmq_order_event_consumer_persists_notification(monkeypatch):
    import json
    from app import consumer, service

    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    monkeypatch.setattr(consumer, "SessionLocal", TestingSessionLocal)

    raw_event = json.dumps(
        {
            "customer_phone": "+919876543210",
            "order_id": 42,
            "order_number": "QIS-1042",
            "status": "PREPARING",
            "title": "Order Preparing",
            "message": "Your order QIS-1042 is now being freshly prepared in our kitchen.",
        }
    ).encode("utf-8")
    consumer.process_order_event(raw_event)

    db = TestingSessionLocal()
    try:
        items = service.list_notifications("+919876543210", db)
        assert len(items) == 1
        assert items[0].order_number == "QIS-1042"
        assert items[0].status == "PREPARING"
    finally:
        db.close()

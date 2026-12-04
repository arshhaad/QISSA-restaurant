"""Tests for placing orders and tracking status including ON_THE_WAY."""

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


def test_place_order_and_progress_through_on_the_way(client: TestClient):
    create_res = client.post(
        "/orders",
        json={
            "customer_phone": "+919876543210",
            "customer_name": "Ameen",
            "delivery_address": "MG Road, Kochi",
            "items": [
                {"dish_name": "Chicken Mandhi", "is_veg": False, "unit_price": 240, "quantity": 2},
                {"dish_name": "Fresh Lime Mint Cooler", "is_veg": True, "unit_price": 70, "quantity": 1},
            ],
        },
    )
    assert create_res.status_code == 201
    order = create_res.json()
    assert order["order_number"] == "QIS-1001"
    assert order["total_amount"] == 550.0
    assert order["status"] == "PENDING"
    assert len(order["items"]) == 2

    # List filtered by phone
    list_res = client.get("/orders", params={"phone": "+919876543210"})
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1

    # Progress through all lifecycle states including ON_THE_WAY
    for next_status in ["PREPARING", "READY", "ON_THE_WAY", "DELIVERED"]:
        patch_res = client.patch(f"/orders/{order['id']}/status", json={"status": next_status})
        assert patch_res.status_code == 200
        assert patch_res.json()["status"] == next_status


def test_invalid_status_rejected(client: TestClient):
    create_res = client.post(
        "/orders",
        json={
            "customer_phone": "+919876543210",
            "customer_name": "Sneha",
            "delivery_address": "Kochi",
            "items": [{"dish_name": "Peri Peri Alfaham", "is_veg": False, "unit_price": 250, "quantity": 1}],
        },
    )
    order_id = create_res.json()["id"]
    bad_res = client.patch(f"/orders/{order_id}/status", json={"status": "UNKNOWN"})
    assert bad_res.status_code == 422


def test_order_notification_retries_on_transient_error(client: TestClient, monkeypatch):
    import httpx
    from app import service

    attempts = 0

    def flaky_post(url: str, json: dict, timeout: float):
        nonlocal attempts
        attempts += 1
        req = httpx.Request("POST", url)
        if attempts < 3:
            raise httpx.ConnectError("temporary outage", request=req)
        return httpx.Response(201, request=req, json={"id": 1})

    monkeypatch.setattr(service.httpx, "post", flaky_post)

    res = client.post(
        "/orders",
        json={
            "customer_phone": "+919876543210",
            "customer_name": "Arsh",
            "delivery_address": "Kochi",
            "items": [{"dish_name": "Chicken Mandhi", "is_veg": False, "unit_price": 240, "quantity": 1}],
        },
    )
    assert res.status_code == 201
    assert attempts == 3


def test_step_by_step_status_transitions_and_rollback_rules(client: TestClient):
    create_res = client.post(
        "/orders",
        json={
            "customer_phone": "+919876543210",
            "customer_name": "Arsh",
            "delivery_address": "Kochi",
            "items": [{"dish_name": "Alfaham Mandhi", "is_veg": False, "unit_price": 270, "quantity": 1}],
        },
    )
    order_id = create_res.json()["id"]

    # Cannot skip PENDING -> DELIVERED
    skip_res = client.patch(f"/orders/{order_id}/status", json={"status": "DELIVERED"})
    assert skip_res.status_code == 400

    # Valid step-by-step progression up to ON_THE_WAY
    assert client.patch(f"/orders/{order_id}/status", json={"status": "PREPARING"}).status_code == 200

    # Cannot go back PREPARING -> PENDING
    back_pending = client.patch(f"/orders/{order_id}/status", json={"status": "PENDING"})
    assert back_pending.status_code == 400

    assert client.patch(f"/orders/{order_id}/status", json={"status": "READY"}).status_code == 200
    assert client.patch(f"/orders/{order_id}/status", json={"status": "ON_THE_WAY"}).status_code == 200

    # Can go back ON_THE_WAY -> PREPARING
    rollback = client.patch(f"/orders/{order_id}/status", json={"status": "PREPARING"})
    assert rollback.status_code == 200
    assert rollback.json()["status"] == "PREPARING"

    # Progress to DELIVERED and verify final state is locked
    assert client.patch(f"/orders/{order_id}/status", json={"status": "READY"}).status_code == 200
    assert client.patch(f"/orders/{order_id}/status", json={"status": "ON_THE_WAY"}).status_code == 200
    assert client.patch(f"/orders/{order_id}/status", json={"status": "DELIVERED"}).status_code == 200

    locked_res = client.patch(f"/orders/{order_id}/status", json={"status": "PREPARING"})
    assert locked_res.status_code == 400


def test_agent_assignment_cancellation_reason_and_filter(client: TestClient):
    res1 = client.post(
        "/orders",
        json={
            "customer_phone": "+919876543210",
            "customer_name": "Arsh",
            "delivery_address": "Kochi",
            "items": [{"dish_name": "Chicken Mandhi", "is_veg": False, "unit_price": 240, "quantity": 1}],
        },
    )
    order_id = res1.json()["id"]

    assign_res = client.patch(
        f"/orders/{order_id}/assign",
        json={
            "delivery_agent_id": 7,
            "delivery_agent_name": "Rafi",
            "delivery_agent_phone": "+919900112233",
        },
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["delivery_agent_id"] == 7
    assert assign_res.json()["delivery_agent_name"] == "Rafi"

    filtered = client.get("/orders", params={"agent_id": 7})
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1

    cancel_res = client.patch(
        f"/orders/{order_id}/status",
        json={"status": "CANCELLED", "cancelled_by": "CUSTOMER", "cancellation_reason": "Changed mind"},
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["cancelled_by"] == "CUSTOMER"
    assert cancel_res.json()["cancellation_reason"] == "Changed mind"
    assert cancel_res.json()["cancelled_at"] is not None


def test_order_events_published_via_rabbitmq(client: TestClient, monkeypatch):
    from app import service

    published: list[tuple[str, dict]] = []

    def fake_publish(routing_key: str, payload: dict) -> bool:
        published.append((routing_key, payload))
        return True

    def fail_http(*args, **kwargs):
        raise AssertionError("HTTP fallback should not be called when RabbitMQ publish succeeds")

    monkeypatch.setattr(service, "publish_order_event_sync", fake_publish)
    monkeypatch.setattr(service.httpx, "post", fail_http)

    res = client.post(
        "/orders",
        json={
            "customer_phone": "+919876543210",
            "customer_name": "Arsh",
            "delivery_address": "Kochi",
            "items": [{"dish_name": "Chicken Mandhi", "is_veg": False, "unit_price": 240, "quantity": 1}],
        },
    )
    assert res.status_code == 201
    order_id = res.json()["id"]
    assert published[-1][0] == "order.created"
    assert published[-1][1]["order_number"] == "QIS-1001"

    client.patch(
        f"/orders/{order_id}/assign",
        json={"delivery_agent_id": 9, "delivery_agent_name": "Rafi", "delivery_agent_phone": "+919900112233"},
    )
    for step in ("PREPARING", "READY", "ON_THE_WAY", "DELIVERED"):
        assert client.patch(f"/orders/{order_id}/status", json={"status": step}).status_code == 200

    keys = [k for k, _ in published]
    assert keys == [
        "order.created",
        "order.status_updated",
        "order.status_updated",
        "order.status_updated",
        "order.delivered",
    ]
    assert published[-1][1]["agent_id"] == 9

"""Tests for customer profiles, saved addresses, and admin block/unblock."""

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


def test_get_or_create_by_phone_and_upsert_profile(client: TestClient):
    res = client.get("/users/by-phone/+919876543210")
    assert res.status_code == 200
    profile = res.json()
    assert profile["phone_number"] == "+919876543210"
    assert profile["is_active"] is True

    update_res = client.put(
        "/users/profile",
        json={
            "phone_number": "+919876543210",
            "first_name": "Ameen",
            "last_name": "K.",
            "address_line": "MG Road, Flat 4B",
            "town": "Kochi",
            "landmark": "Metro Pillar 612",
        },
    )
    assert update_res.status_code == 200
    updated = update_res.json()
    assert updated["name"] == "Ameen K."
    assert updated["first_name"] == "Ameen"
    assert updated["last_name"] == "K."
    assert updated["town"] == "Kochi"
    assert updated["landmark"] == "Metro Pillar 612"
    assert updated["default_address"] == "MG Road, Flat 4B, Kochi, Near Metro Pillar 612"


def test_admin_block_prevents_profile_update_until_unblocked(client: TestClient):
    create_res = client.post(
        "/users",
        json={
            "phone_number": "+919946150870",
            "name": "Sneha R.",
            "default_address": "Marine Drive, Kochi",
        },
    )
    assert create_res.status_code == 201
    user_id = create_res.json()["id"]

    # Block user
    block_res = client.patch(f"/users/{user_id}", json={"is_active": False})
    assert block_res.status_code == 200
    assert block_res.json()["is_active"] is False

    # Blocked user cannot update profile
    blocked_put = client.put(
        "/users/profile",
        json={"phone_number": "+919946150870", "name": "Sneha", "default_address": "New Addr"},
    )
    assert blocked_put.status_code == 403

    # Unblock user
    unblock_res = client.patch(f"/users/{user_id}", json={"is_active": True})
    assert unblock_res.status_code == 200
    assert unblock_res.json()["is_active"] is True

    # Delete user
    del_res = client.delete(f"/users/{user_id}")
    assert del_res.status_code == 204


def test_create_list_and_delete_addresses(client: TestClient):
    res1 = client.post(
        "/users/addresses",
        json={
            "phone_number": "+919876543210",
            "first_name": "Arsh",
            "last_name": "K",
            "address_line": "MG Road 12",
            "town": "Kochi",
            "landmark": "Near Metro",
        },
    )
    assert res1.status_code == 201
    addr_id = res1.json()["id"]

    list_res = client.get("/users/addresses", params={"phone": "+919876543210"})
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["town"] == "Kochi"

    del_res = client.delete(f"/users/addresses/{addr_id}")
    assert del_res.status_code == 204


def test_health_timing_headers_and_metrics(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert "X-Request-ID" in res.headers
    assert "X-Process-Time-Ms" in res.headers
    metrics = client.get("/metrics")
    assert metrics.status_code == 200
    assert metrics.json()["service"] == "user-service"

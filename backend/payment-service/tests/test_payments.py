"""Tests for COD and UPI (9946150870) payment endpoints."""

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


def test_upi_info_returns_merchant_number(client: TestClient):
    res = client.get("/payments/upi-info")
    assert res.status_code == 200
    data = res.json()
    assert data["upi_number"] == "9946150870"
    assert data["upi_vpa"] == "9946150870@upi"


def test_cod_payment_records_pending(client: TestClient):
    res = client.post(
        "/payments/charge",
        json={
            "order_id": 1,
            "order_number": "QIS-1001",
            "customer_phone": "+919876543210",
            "amount": 550,
            "method": "COD",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["method"] == "COD"
    assert data["status"] == "PENDING"
    assert data["provider_ref"].startswith("COD-")


def test_upi_payment_records_paid_and_fetches_by_order(client: TestClient):
    res = client.post(
        "/payments/charge",
        json={
            "order_id": 2,
            "order_number": "QIS-1002",
            "customer_phone": "+919946150870",
            "amount": 360,
            "method": "UPI",
            "upi_ref": "UTR445566",
        },
    )
    assert res.status_code == 201
    data = res.json()
    assert data["method"] == "UPI"
    assert data["status"] == "PAID"
    assert data["upi_vpa"] == "9946150870@upi"
    assert data["provider_ref"] == "UTR445566"

    get_res = client.get("/payments/order/2")
    assert get_res.status_code == 200
    assert get_res.json()["provider_ref"] == "UTR445566"


def test_health_timing_headers_and_metrics(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert "X-Request-ID" in res.headers
    assert "X-Process-Time-Ms" in res.headers
    metrics = client.get("/metrics")
    assert metrics.status_code == 200
    assert metrics.json()["service"] == "payment-service"

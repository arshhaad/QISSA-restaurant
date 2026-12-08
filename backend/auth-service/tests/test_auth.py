"""Tests for Indian phone-number-only authentication."""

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


@pytest.mark.parametrize(
    ("raw_phone", "expected"),
    [
        ("9876543210", "+919876543210"),
        ("+919876543210", "+919876543210"),
        ("+91 98765 43210", "+919876543210"),
        ("91-98765-43210", "+919876543210"),
        ("09876543210", "+919876543210"),
        ("6000000001", "+916000000001"),
    ],
)
def test_accepts_valid_indian_phone_formats(client: TestClient, raw_phone: str, expected: str):
    res = client.post("/auth/request-otp", json={"phone_number": raw_phone})
    assert res.status_code == 200
    body = res.json()
    assert body["phone_number"] == expected
    assert len(body["dev_otp"]) == 6


@pytest.mark.parametrize(
    "invalid_phone",
    [
        "",
        "1234567890",        # Does not start with 6-9
        "5987654321",        # Starts with 5 (invalid in India)
        "987654321",         # 9 digits (too short)
        "98765432101",       # 11 digits without leading 0/91
        "+14155552671",      # US number
        "+447911123456",     # UK number
        "abcdefghij",        # Non-digits
    ],
)
def test_rejects_non_indian_or_invalid_phone_numbers(client: TestClient, invalid_phone: str):
    res = client.post("/auth/request-otp", json={"phone_number": invalid_phone})
    assert res.status_code == 422


def test_full_otp_login_and_me_flow(client: TestClient):
    otp_res = client.post("/auth/request-otp", json={"phone_number": "9876543210"})
    assert otp_res.status_code == 200
    otp = otp_res.json()["dev_otp"]

    # Wrong OTP fails
    bad_res = client.post("/auth/verify-otp", json={"phone_number": "+919876543210", "otp": "000000"})
    if otp != "000000":
        assert bad_res.status_code == 400

    # Valid OTP issues JWT
    verify_res = client.post("/auth/verify-otp", json={"phone_number": "+91 98765 43210", "otp": otp})
    assert verify_res.status_code == 200
    data = verify_res.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["phone_number"] == "+919876543210"
    assert data["user"]["is_verified"] is True

    # Token works on /auth/me
    me_res = client.get("/auth/me", headers={"Authorization": f"Bearer {data['access_token']}"})
    assert me_res.status_code == 200
    assert me_res.json()["phone_number"] == "+919876543210"

    # Reusing the same OTP fails
    reuse_res = client.post("/auth/verify-otp", json={"phone_number": "9876543210", "otp": otp})
    assert reuse_res.status_code == 400


def test_me_requires_valid_token(client: TestClient):
    assert client.get("/auth/me").status_code == 401
    assert client.get("/auth/me", headers={"Authorization": "Bearer invalid"}).status_code == 401


def test_health_timing_headers_and_metrics(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert "X-Request-ID" in res.headers
    assert "X-Process-Time-Ms" in res.headers
    metrics = client.get("/metrics")
    assert metrics.status_code == 200
    assert metrics.json()["service"] == "auth-service"

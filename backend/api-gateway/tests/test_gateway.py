"""Tests for the QISSA API Gateway reverse proxy, health aggregation, JWT check, and retries."""

from datetime import datetime, timedelta, timezone

import httpx
import jwt
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app


def _mock_handler(request: httpx.Request) -> httpx.Response:
    if request.url.path == "/health":
        return httpx.Response(200, json={"status": "ok"})
    if request.url.path == "/metrics":
        port_service = {
            8001: "auth-service",
            8002: "user-service",
            8003: "menu-service",
            8004: "order-service",
            8006: "payment-service",
            8007: "notification-service",
            8008: "delivery-service",
        }.get(request.url.port, "unknown")
        extra = {"menu_cache_hits": 4, "menu_cache_misses": 1} if port_service == "menu-service" else {}
        return httpx.Response(
            200,
            json={
                "service": port_service,
                "requests_total": 3,
                "errors_total": 0,
                "avg_latency_ms": 2.5,
                "extra": extra,
            },
        )
    return httpx.Response(
        200,
        json={
            "method": request.method,
            "target": str(request.url),
            "user_id": request.headers.get("x-authenticated-user-id"),
            "phone": request.headers.get("x-authenticated-phone"),
        },
    )


def test_gateway_health_and_proxy_routing():
    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(
            transport=httpx.MockTransport(_mock_handler)
        )

        health_res = client.get("/health")
        assert health_res.status_code == 200
        body = health_res.json()
        assert body["status"] == "ok"
        assert set(body["upstreams"].keys()) == {
            "auth",
            "users",
            "menu",
            "orders",
            "payments",
            "notifications",
            "delivery",
        }

        menu_res = client.get("/menu/categories", params={"veg": "true"})
        assert menu_res.status_code == 200
        assert menu_res.json()["target"] == "http://127.0.0.1:8003/menu/categories?veg=true"

        orders_res = client.post("/orders", json={"items": []})
        assert orders_res.status_code == 200
        assert orders_res.json()["target"] == "http://127.0.0.1:8004/orders"

        missing_res = client.get("/unknown/path")
        assert missing_res.status_code == 404

        overview_res = client.get("/metrics/overview")
        assert overview_res.status_code == 200
        overview = overview_res.json()
        assert overview["summary"]["services_up"] == 8
        assert overview["summary"]["menu_cache_hits"] == 4


def test_gateway_jwt_validation_and_identity_forwarding(monkeypatch):
    valid_token = jwt.encode(
        {
            "sub": "42",
            "phone_number": "+919946150870",
            "exp": int((datetime.now(timezone.utc) + timedelta(minutes=15)).timestamp()),
        },
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )

    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(
            transport=httpx.MockTransport(_mock_handler)
        )

        # Invalid Bearer token is rejected at the gateway before hitting upstream
        bad_res = client.get("/orders", headers={"Authorization": "Bearer invalid.jwt.token"})
        assert bad_res.status_code == 401

        # Valid Bearer token injects identity headers upstream
        ok_res = client.get("/orders", headers={"Authorization": f"Bearer {valid_token}"})
        assert ok_res.status_code == 200
        assert ok_res.json()["user_id"] == "42"
        assert ok_res.json()["phone"] == "+919946150870"

        # Strict mode blocks anonymous protected routes while leaving public GET /menu & /auth open
        monkeypatch.setattr(settings, "enforce_jwt_auth", True)
        blocked_res = client.post("/orders", json={"items": []})
        assert blocked_res.status_code == 401

        public_menu = client.get("/menu/categories")
        assert public_menu.status_code == 200

        public_auth = client.post("/auth/request-otp", json={"phone_number": "9946150870"})
        assert public_auth.status_code == 200


def test_gateway_retries_idempotent_get_on_connect_error():
    attempts = 0

    def flaky_handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            raise httpx.ConnectError("transient connection drop", request=request)
        return httpx.Response(200, json={"ok": True, "attempts": attempts})

    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(
            transport=httpx.MockTransport(flaky_handler)
        )
        res = client.get("/menu/categories")
        assert res.status_code == 200
        assert res.json() == {"ok": True, "attempts": 2}
        assert "X-Process-Time-Ms" in res.headers
        assert "X-Request-ID" in res.headers

        metrics_res = client.get("/metrics")
        assert metrics_res.status_code == 200
        assert metrics_res.json()["service"] == "api-gateway"
        assert metrics_res.json()["requests_total"] >= 1

"""Service layer for API Gateway routing, JWT edge verification, and upstream retries."""

import asyncio

import httpx
import jwt
from fastapi import HTTPException, status
from tenacity import AsyncRetrying, retry_if_exception_type, stop_after_attempt, wait_fixed

from app.config import settings

HOP_BY_HOP_HEADERS = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
    "host",
    "content-length",
}

IDEMPOTENT_METHODS = {"GET", "HEAD", "OPTIONS"}


def get_service_routes() -> dict[str, str]:
    """Map top-level API prefixes to upstream microservice base URLs."""
    return {
        "auth": settings.auth_service_url.rstrip("/"),
        "users": settings.user_service_url.rstrip("/"),
        "menu": settings.menu_service_url.rstrip("/"),
        "orders": settings.order_service_url.rstrip("/"),
        "payments": settings.payment_service_url.rstrip("/"),
        "notifications": settings.notification_service_url.rstrip("/"),
        "delivery": settings.delivery_service_url.rstrip("/"),
    }


def is_protected_route(service_prefix: str, method: str) -> bool:
    """Return True when a route requires authentication in strict gateway mode."""
    if service_prefix == "auth":
        return False
    if service_prefix == "delivery":
        return False
    if service_prefix == "menu" and method.upper() == "GET":
        return False
    return True


def verify_gateway_jwt(
    service_prefix: str,
    method: str,
    auth_header: str | None,
) -> dict[str, str]:
    """Verify Bearer JWT at the gateway edge and return identity headers for upstreams."""
    if service_prefix in ("auth", "delivery"):
        return {}

    if not auth_header:
        if settings.enforce_jwt_auth and is_protected_route(service_prefix, method):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Missing bearer token.",
            )
        return {}

    scheme, _, token = auth_header.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authorization header.",
        )

    try:
        claims = jwt.decode(
            token.strip(),
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token at API gateway.",
        ) from exc

    identity_headers: dict[str, str] = {}
    if claims.get("sub") is not None:
        identity_headers["X-Authenticated-User-Id"] = str(claims["sub"])
    if claims.get("phone_number") is not None:
        identity_headers["X-Authenticated-Phone"] = str(claims["phone_number"])
    return identity_headers


async def _check_upstream(client: httpx.AsyncClient, name: str, base_url: str) -> tuple[str, str]:
    try:
        res = await client.get(f"{base_url}/health", timeout=2.0)
        return name, "ok" if res.status_code == 200 else f"http_{res.status_code}"
    except httpx.HTTPError:
        return name, "unreachable"


async def aggregate_health(client: httpx.AsyncClient) -> dict:
    """Aggregate gateway liveness and health status of all downstream services."""
    routes = get_service_routes()
    results = await asyncio.gather(
        *[_check_upstream(client, name, url) for name, url in routes.items()]
    )
    services = dict(results)
    overall = "ok" if all(v == "ok" for v in services.values()) else "degraded"
    return {"status": overall, "service": "api-gateway", "upstreams": services}


async def _fetch_upstream_metrics(
    client: httpx.AsyncClient,
    name: str,
    base_url: str,
) -> dict:
    try:
        res = await client.get(f"{base_url}/metrics", timeout=2.0)
        if res.status_code == 200:
            data = res.json()
            return {
                "service": data.get("service", name),
                "status": "ok",
                "requests_total": int(data.get("requests_total", 0)),
                "errors_total": int(data.get("errors_total", 0)),
                "avg_latency_ms": float(data.get("avg_latency_ms", 0.0)),
                "extra": data.get("extra", {}),
            }
        return {
            "service": name,
            "status": f"http_{res.status_code}",
            "requests_total": 0,
            "errors_total": 0,
            "avg_latency_ms": 0.0,
            "extra": {},
        }
    except httpx.HTTPError:
        return {
            "service": name,
            "status": "unreachable",
            "requests_total": 0,
            "errors_total": 0,
            "avg_latency_ms": 0.0,
            "extra": {},
        }


async def aggregate_metrics(client: httpx.AsyncClient, gateway_metrics: dict) -> dict:
    """Aggregate gateway and upstream microservice metrics into one JSON view for Grafana."""
    routes = get_service_routes()
    upstream_rows = await asyncio.gather(
        *[_fetch_upstream_metrics(client, name, url) for name, url in routes.items()]
    )
    gateway_row = {
        "service": gateway_metrics.get("service", "api-gateway"),
        "status": "ok",
        "requests_total": int(gateway_metrics.get("requests_total", 0)),
        "errors_total": int(gateway_metrics.get("errors_total", 0)),
        "avg_latency_ms": float(gateway_metrics.get("avg_latency_ms", 0.0)),
        "extra": gateway_metrics.get("extra", {}),
    }
    all_services = [gateway_row, *upstream_rows]
    menu_extra = next((s["extra"] for s in upstream_rows if s["service"] == "menu-service"), {})
    services_up = sum(1 for s in all_services if s["status"] == "ok")
    total_requests = sum(s["requests_total"] for s in all_services)
    total_errors = sum(s["errors_total"] for s in all_services)

    return {
        "summary": {
            "services_up": services_up,
            "total_services": len(all_services),
            "total_requests": total_requests,
            "total_errors": total_errors,
            "menu_cache_hits": int(menu_extra.get("menu_cache_hits", 0)),
            "menu_cache_misses": int(menu_extra.get("menu_cache_misses", 0)),
        },
        "services": all_services,
    }


async def forward_request(
    client: httpx.AsyncClient,
    method: str,
    target_url: str,
    query_params,
    headers: dict[str, str],
    body: bytes,
) -> httpx.Response:
    """Forward an HTTP request upstream, retrying idempotent GET/OPTIONS on transient transport errors."""
    if method.upper() in IDEMPOTENT_METHODS:
        async for attempt in AsyncRetrying(
            stop=stop_after_attempt(2),
            wait=wait_fixed(0.1),
            retry=retry_if_exception_type((httpx.ConnectError, httpx.ReadTimeout)),
            reraise=True,
        ):
            with attempt:
                return await client.request(
                    method=method,
                    url=target_url,
                    params=query_params,
                    headers=headers,
                    content=body,
                )

    return await client.request(
        method=method,
        url=target_url,
        params=query_params,
        headers=headers,
        content=body,
    )

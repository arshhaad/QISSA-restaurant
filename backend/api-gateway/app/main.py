"""FastAPI reverse-proxy API Gateway for QISSA Restaurant microservices."""

from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app import service
from app.config import settings
from app.observability import install_observability


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage a shared async HTTP client across requests."""
    app.state.http_client = httpx.AsyncClient(timeout=10.0)
    try:
        yield
    finally:
        await app.state.http_client.aclose()


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
install_observability(app, "api-gateway")


@app.get("/health", tags=["health"])
async def health_check(request: Request) -> dict:
    """Return gateway liveness and downstream service health status."""
    return await service.aggregate_health(request.app.state.http_client)


@app.get("/metrics/overview", tags=["monitoring"])
async def metrics_overview(request: Request) -> dict:
    """Aggregate JSON metrics across the gateway and all microservices for Grafana."""
    gateway_metrics = request.app.state.get_metrics()
    return await service.aggregate_metrics(request.app.state.http_client, gateway_metrics)


@app.api_route(
    "/{service_prefix}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
)
@app.api_route(
    "/{service_prefix}/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
)
async def proxy_request(
    service_prefix: str,
    request: Request,
    path: str = "",
) -> Response:
    """Validate optional/enforced JWTs and forward matching requests upstream."""
    routes = service.get_service_routes()
    upstream_base = routes.get(service_prefix)
    if upstream_base is None:
        return Response(
            content='{"detail":"Service route not found."}',
            status_code=404,
            media_type="application/json",
        )

    try:
        identity_headers = service.verify_gateway_jwt(
            service_prefix=service_prefix,
            method=request.method,
            auth_header=request.headers.get("authorization"),
        )
    except HTTPException as exc:
        return Response(
            content=f'{{"detail":"{exc.detail}"}}',
            status_code=exc.status_code,
            media_type="application/json",
        )

    target_url = f"{upstream_base}/{service_prefix}"
    if path:
        target_url = f"{target_url}/{path}"

    forwarded_headers = {
        k: v for k, v in request.headers.items() if k.lower() not in service.HOP_BY_HOP_HEADERS
    }
    forwarded_headers.update(identity_headers)
    body = await request.body()

    try:
        upstream_res = await service.forward_request(
            client=request.app.state.http_client,
            method=request.method,
            target_url=target_url,
            query_params=request.query_params,
            headers=forwarded_headers,
            body=body,
        )
    except httpx.HTTPError as exc:
        return Response(
            content=f'{{"detail":"Upstream {service_prefix} service unavailable: {exc}"}}',
            status_code=502,
            media_type="application/json",
        )

    response_headers = {
        k: v for k, v in upstream_res.headers.items() if k.lower() not in service.HOP_BY_HOP_HEADERS
    }
    return Response(
        content=upstream_res.content,
        status_code=upstream_res.status_code,
        headers=response_headers,
    )

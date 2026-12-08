"""Structured JSON request logging, timing headers, and JSON /metrics endpoint."""

from collections import Counter, defaultdict
import json
import logging
import re
import time
from typing import Any, Callable
import uuid

from fastapi import FastAPI, Request

_NUMERIC_SEGMENT_RE = re.compile(r"/\d+(?=/|$)")


def _normalize_path(path: str) -> str:
    return _NUMERIC_SEGMENT_RE.sub("/{id}", path)


def install_observability(
    app: FastAPI,
    service_name: str,
    extra_metrics_fn: Callable[[], dict[str, Any]] | None = None,
) -> None:
    """Attach structured logging, latency middleware, and JSON /metrics to FastAPI."""
    logger = logging.getLogger(f"qissa.{service_name}")
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(message)s"))
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False

    requests_total: Counter[tuple[str, str]] = Counter()
    errors_total: Counter[tuple[str, str]] = Counter()
    duration_ms_sum: dict[tuple[str, str], float] = defaultdict(float)

    def snapshot() -> dict[str, Any]:
        total_req = sum(requests_total.values())
        total_err = sum(errors_total.values())
        total_ms = sum(duration_ms_sum.values())
        routes = [
            {
                "method": method,
                "path": path,
                "requests": count,
                "errors": errors_total[(method, path)],
                "avg_latency_ms": round(duration_ms_sum[(method, path)] / count, 2) if count else 0.0,
            }
            for (method, path), count in sorted(requests_total.items())
        ]
        return {
            "service": service_name,
            "requests_total": total_req,
            "errors_total": total_err,
            "avg_latency_ms": round(total_ms / total_req, 2) if total_req else 0.0,
            "routes": routes,
            "extra": extra_metrics_fn() if extra_metrics_fn is not None else {},
        }

    app.state.get_metrics = snapshot

    @app.middleware("http")
    async def observability_middleware(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = (time.perf_counter() - start) * 1000.0

        norm_path = _normalize_path(request.url.path)
        if not norm_path.startswith("/metrics"):
            requests_total[(request.method, norm_path)] += 1
            duration_ms_sum[(request.method, norm_path)] += duration_ms
            if response.status_code >= 400:
                errors_total[(request.method, norm_path)] += 1

        response.headers["X-Request-ID"] = request_id
        response.headers["X-Process-Time-Ms"] = f"{duration_ms:.2f}"
        logger.info(
            json.dumps(
                {
                    "service": service_name,
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.url.path,
                    "status": response.status_code,
                    "duration_ms": round(duration_ms, 2),
                }
            )
        )
        return response

    @app.get("/metrics", include_in_schema=False)
    def metrics_endpoint() -> dict[str, Any]:
        """Return live request, error, latency, and optional service metrics as JSON."""
        return snapshot()

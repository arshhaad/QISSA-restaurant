"""Structured JSON request logging, timing headers, and Prometheus /metrics."""

from collections import Counter, defaultdict
import json
import logging
import re
import time
from typing import Callable
import uuid

from fastapi import FastAPI, Request
from fastapi.responses import PlainTextResponse

_NUMERIC_SEGMENT_RE = re.compile(r"/\d+(?=/|$)")


def _normalize_path(path: str) -> str:
    return _NUMERIC_SEGMENT_RE.sub("/{id}", path)


def install_observability(
    app: FastAPI,
    service_name: str,
    extra_metrics_fn: Callable[[], list[str]] | None = None,
) -> None:
    """Attach structured logging, latency middleware, and /metrics endpoint to FastAPI."""
    logger = logging.getLogger(f"qissa.{service_name}")
    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(logging.Formatter("%(message)s"))
        logger.addHandler(handler)
        logger.setLevel(logging.INFO)
        logger.propagate = False

    requests_total: Counter[tuple[str, str, int]] = Counter()
    errors_total: Counter[tuple[str, str]] = Counter()
    duration_ms_sum: dict[tuple[str, str], float] = defaultdict(float)
    duration_ms_count: Counter[tuple[str, str]] = Counter()

    @app.middleware("http")
    async def observability_middleware(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = (time.perf_counter() - start) * 1000.0

        norm_path = _normalize_path(request.url.path)
        if norm_path != "/metrics":
            requests_total[(request.method, norm_path, response.status_code)] += 1
            duration_ms_sum[(request.method, norm_path)] += duration_ms
            duration_ms_count[(request.method, norm_path)] += 1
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
    def prometheus_metrics() -> PlainTextResponse:
        lines = [
            "# HELP qissa_http_requests_total Total HTTP requests handled.",
            "# TYPE qissa_http_requests_total counter",
        ]
        for (method, path, code), count in sorted(requests_total.items()):
            lines.append(
                f'qissa_http_requests_total{{service="{service_name}",method="{method}",path="{path}",status="{code}"}} {count}'
            )

        lines.extend(
            [
                "# HELP qissa_http_errors_total Total HTTP 4xx/5xx responses.",
                "# TYPE qissa_http_errors_total counter",
            ]
        )
        for (method, path), count in sorted(errors_total.items()):
            lines.append(
                f'qissa_http_errors_total{{service="{service_name}",method="{method}",path="{path}"}} {count}'
            )

        lines.extend(
            [
                "# HELP qissa_http_request_duration_ms_sum Cumulative request latency in milliseconds.",
                "# TYPE qissa_http_request_duration_ms_sum counter",
            ]
        )
        for (method, path), total_ms in sorted(duration_ms_sum.items()):
            lines.append(
                f'qissa_http_request_duration_ms_sum{{service="{service_name}",method="{method}",path="{path}"}} {total_ms:.2f}'
            )

        lines.extend(
            [
                "# HELP qissa_http_request_duration_ms_count Total timed requests.",
                "# TYPE qissa_http_request_duration_ms_count counter",
            ]
        )
        for (method, path), count in sorted(duration_ms_count.items()):
            lines.append(
                f'qissa_http_request_duration_ms_count{{service="{service_name}",method="{method}",path="{path}"}} {count}'
            )

        if extra_metrics_fn is not None:
            lines.extend(extra_metrics_fn())

        return PlainTextResponse(
            "\n".join(lines) + "\n",
            media_type="text/plain; version=0.0.4; charset=utf-8",
        )

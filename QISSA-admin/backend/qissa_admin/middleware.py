"""Structured JSON request logging and latency header middleware for Django Admin."""

import json
import logging
import time
import uuid

logger = logging.getLogger("qissa.admin_backend")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False


class RequestTimingLoggingMiddleware:
    """Attach X-Request-ID and X-Process-Time-Ms headers and emit JSON access logs."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
        start = time.perf_counter()
        response = self.get_response(request)
        duration_ms = (time.perf_counter() - start) * 1000.0

        response["X-Request-ID"] = request_id
        response["X-Process-Time-Ms"] = f"{duration_ms:.2f}"
        logger.info(
            json.dumps(
                {
                    "service": "qissa-admin-backend",
                    "request_id": request_id,
                    "method": request.method,
                    "path": request.path,
                    "status": response.status_code,
                    "duration_ms": round(duration_ms, 2),
                }
            )
        )
        return response

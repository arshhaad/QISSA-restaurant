"""Redis cache helper with safe fallback and hit/miss metrics for menu reads."""

import json
import logging
import time
from typing import Any

import redis

from app.config import settings

logger = logging.getLogger(__name__)

_RETRY_COOLDOWN_SECONDS = 10.0
_next_retry_at = 0.0
_client: redis.Redis | None = None
_stats = {"hits": 0, "misses": 0}


def get_redis_client() -> redis.Redis | None:
    """Return an active Redis client or None when disabled/in cooldown."""
    global _client, _next_retry_at

    if not settings.redis_enabled:
        return None
    if time.monotonic() < _next_retry_at:
        return None
    if _client is None:
        _client = redis.Redis.from_url(
            settings.redis_url,
            decode_responses=True,
            socket_connect_timeout=0.3,
            socket_timeout=0.3,
        )
    return _client


def _mark_failure(exc: Exception) -> None:
    global _next_retry_at
    _next_retry_at = time.monotonic() + _RETRY_COOLDOWN_SECONDS
    logger.debug("Redis unavailable, falling back to DB: %s", exc)


def get_cached_json(key: str) -> Any | None:
    """Fetch and deserialize a JSON cache entry, tracking hits and misses."""
    client = get_redis_client()
    if client is None:
        _stats["misses"] += 1
        return None
    try:
        raw = client.get(key)
    except Exception as exc:  # noqa: BLE001 - degrade gracefully to DB
        _mark_failure(exc)
        _stats["misses"] += 1
        return None

    if raw is None:
        _stats["misses"] += 1
        return None

    _stats["hits"] += 1
    return json.loads(raw)


def set_cached_json(key: str, payload: Any, ttl_seconds: int | None = None) -> None:
    """Serialize and store a JSON cache entry with TTL."""
    client = get_redis_client()
    if client is None:
        return
    ttl = ttl_seconds or settings.menu_cache_ttl_seconds
    try:
        client.set(key, json.dumps(payload), ex=ttl)
    except Exception as exc:  # noqa: BLE001 - degrade gracefully
        _mark_failure(exc)


def invalidate_menu_cache() -> None:
    """Clear cached menu categories and dishes after any catalog mutation."""
    client = get_redis_client()
    if client is None:
        return
    try:
        keys = list(client.scan_iter(match="menu:*"))
        if keys:
            client.delete(*keys)
    except Exception as exc:  # noqa: BLE001 - degrade gracefully
        _mark_failure(exc)


def get_cache_stats() -> dict[str, int]:
    """Return cumulative cache hit/miss counts for monitoring."""
    return dict(_stats)

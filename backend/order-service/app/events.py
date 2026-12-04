"""RabbitMQ event publisher for asynchronous order lifecycle messaging."""

import asyncio
import json
import logging
import time

import aio_pika

from app.config import settings

logger = logging.getLogger(__name__)

_BROKER_RETRY_COOLDOWN_SECONDS = 10.0
_next_retry_at = 0.0


async def publish_order_event(routing_key: str, payload: dict) -> bool:
    """Publish a persistent JSON event to the QISSA topic exchange."""
    global _next_retry_at

    if not settings.rabbitmq_enabled:
        return False
    if time.monotonic() < _next_retry_at:
        return False

    try:
        connection = await asyncio.wait_for(
            aio_pika.connect(settings.rabbitmq_url, timeout=0.4),
            timeout=0.4,
        )
        async with connection:
            channel = await connection.channel()
            exchange = await channel.declare_exchange(
                settings.rabbitmq_exchange,
                aio_pika.ExchangeType.TOPIC,
                durable=True,
            )
            message = aio_pika.Message(
                body=json.dumps(payload).encode("utf-8"),
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                content_type="application/json",
            )
            await exchange.publish(message, routing_key=routing_key)
        _next_retry_at = 0.0
        return True
    except Exception as exc:  # noqa: BLE001 - fall back to HTTP when broker is offline
        _next_retry_at = time.monotonic() + _BROKER_RETRY_COOLDOWN_SECONDS
        logger.debug("RabbitMQ publish skipped (%s): %s", routing_key, exc)
        return False


def publish_order_event_sync(routing_key: str, payload: dict) -> bool:
    """Synchronous wrapper for publishing order events from sync service handlers."""
    if not settings.rabbitmq_enabled:
        return False

    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(publish_order_event(routing_key, payload))

    # Avoid nesting asyncio.run when invoked inside an active event loop.
    return False

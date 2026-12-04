"""RabbitMQ consumer that persists customer notifications from order events."""

import asyncio
import json
import logging

import aio_pika

from app import service
from app.config import settings
from app.database import SessionLocal
from app.schemas import NotificationCreateIn

logger = logging.getLogger(__name__)

QUEUE_NAME = "notification.orders"
BINDING_KEY = "order.*"


def process_order_event(raw_body: bytes) -> None:
    """Parse an order event payload and store the corresponding notification."""
    data = json.loads(raw_body.decode("utf-8"))
    payload = NotificationCreateIn(
        customer_phone=data["customer_phone"],
        order_id=int(data["order_id"]),
        order_number=data["order_number"],
        status=data["status"],
        title=data["title"],
        message=data["message"],
    )
    db = SessionLocal()
    try:
        service.create_notification(payload, db)
    finally:
        db.close()


async def _handle_message(message: aio_pika.abc.AbstractIncomingMessage) -> None:
    async with message.process(requeue=True):
        await asyncio.to_thread(process_order_event, message.body)


async def run_consumer() -> None:
    """Connect to RabbitMQ and consume order.* events with automatic reconnect."""
    if not settings.rabbitmq_enabled:
        return

    while True:
        try:
            connection = await aio_pika.connect_robust(settings.rabbitmq_url, timeout=1.5)
            async with connection:
                channel = await connection.channel()
                await channel.set_qos(prefetch_count=10)
                exchange = await channel.declare_exchange(
                    settings.rabbitmq_exchange,
                    aio_pika.ExchangeType.TOPIC,
                    durable=True,
                )
                queue = await channel.declare_queue(QUEUE_NAME, durable=True)
                await queue.bind(exchange, routing_key=BINDING_KEY)
                await queue.consume(_handle_message)
                await asyncio.Future()
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001 - retry cleanly if broker starts later
            logger.debug("RabbitMQ notification consumer waiting for broker: %s", exc)
            await asyncio.sleep(5.0)

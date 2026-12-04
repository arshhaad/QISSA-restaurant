"""RabbitMQ consumer that credits delivery agent commission on order.delivered events."""

import asyncio
import json
import logging

import aio_pika

from app import service
from app.config import settings
from app.database import SessionLocal
from app.schemas import InternalCommissionIn

logger = logging.getLogger(__name__)

QUEUE_NAME = "delivery.commissions"
BINDING_KEY = "order.delivered"


def process_delivered_event(raw_body: bytes) -> dict | None:
    """Parse an order.delivered payload and idempotently credit agent commission."""
    data = json.loads(raw_body.decode("utf-8"))
    agent_id = data.get("agent_id")
    if not agent_id:
        return None

    payload = InternalCommissionIn(
        agent_id=int(agent_id),
        order_id=int(data["order_id"]),
        order_number=data["order_number"],
    )
    db = SessionLocal()
    try:
        return service.credit_delivery_commission(payload, db)
    finally:
        db.close()


async def _handle_message(message: aio_pika.abc.AbstractIncomingMessage) -> None:
    async with message.process(requeue=True):
        await asyncio.to_thread(process_delivered_event, message.body)


async def run_consumer() -> None:
    """Connect to RabbitMQ and consume order.delivered events with automatic reconnect."""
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
            logger.debug("RabbitMQ delivery consumer waiting for broker: %s", exc)
            await asyncio.sleep(5.0)

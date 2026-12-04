"""FastAPI entry point for the QISSA Notification Service."""

import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.consumer import run_consumer
from app.database import Base, engine
from app.observability import install_observability
from app.routes import router as notification_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables and start RabbitMQ consumer on startup."""
    Base.metadata.create_all(bind=engine)
    consumer_task = None
    if settings.rabbitmq_enabled and "PYTEST_CURRENT_TEST" not in os.environ:
        consumer_task = asyncio.create_task(run_consumer())
    try:
        yield
    finally:
        if consumer_task is not None:
            consumer_task.cancel()
            await asyncio.gather(consumer_task, return_exceptions=True)


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
install_observability(app, "notification-service")

app.include_router(notification_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Service liveness check."""
    return {"status": "ok", "service": "notification-service"}

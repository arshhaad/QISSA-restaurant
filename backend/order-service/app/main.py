"""FastAPI entry point for the QISSA Order Service."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.database import Base, engine
from app.observability import install_observability
from app.routes import router as order_router


def _ensure_delivery_columns() -> None:
    """Safely add delivery agent and lifecycle timestamp columns to existing SQLite tables."""
    migrations = (
        ("delivery_agent_id", "INTEGER"),
        ("delivery_agent_name", "VARCHAR(120) NOT NULL DEFAULT ''"),
        ("delivery_agent_phone", "VARCHAR(20) NOT NULL DEFAULT ''"),
        ("delivery_earning", "FLOAT NOT NULL DEFAULT 0.0"),
        ("delivered_at", "DATETIME"),
        ("cancelled_at", "DATETIME"),
        ("cancelled_by", "VARCHAR(30) NOT NULL DEFAULT ''"),
        ("cancellation_reason", "VARCHAR(300) NOT NULL DEFAULT ''"),
    )
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(orders)")).fetchall()}
        if not cols:
            return
        for col, col_def in migrations:
            if col not in cols:
                conn.execute(text(f"ALTER TABLE orders ADD COLUMN {col} {col_def}"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables on startup."""
    Base.metadata.create_all(bind=engine)
    _ensure_delivery_columns()
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
install_observability(app, "order-service")

app.include_router(order_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Service liveness check."""
    return {"status": "ok", "service": "order-service"}

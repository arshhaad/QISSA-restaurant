"""FastAPI entry point for the QISSA User Service."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.config import settings
from app.database import Base, engine
from app.observability import install_observability
from app.routes import router as user_router


def _ensure_profile_columns() -> None:
    """Add structured address columns to existing SQLite tables if missing."""
    inspector = inspect(engine)
    if "user_profiles" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("user_profiles")}
    new_cols = {
        "first_name": "VARCHAR(60) NOT NULL DEFAULT ''",
        "last_name": "VARCHAR(60) NOT NULL DEFAULT ''",
        "address_line": "VARCHAR(200) NOT NULL DEFAULT ''",
        "town": "VARCHAR(100) NOT NULL DEFAULT ''",
        "landmark": "VARCHAR(140) NOT NULL DEFAULT ''",
    }
    with engine.begin() as conn:
        for col_name, col_def in new_cols.items():
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE user_profiles ADD COLUMN {col_name} {col_def}"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create database tables and ensure schema columns on startup."""
    Base.metadata.create_all(bind=engine)
    _ensure_profile_columns()
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
install_observability(app, "user-service")

app.include_router(user_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Service liveness check."""
    return {"status": "ok", "service": "user-service"}

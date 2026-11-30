"""FastAPI entry point for the QISSA Menu Service."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.routes import router as menu_router
from app.seed import seed_menu


def _ensure_extra_columns() -> None:
    """Safely add image_url, images_json, and description columns to existing SQLite tables if missing."""
    with engine.begin() as conn:
        for table in ("categories", "dishes"):
            cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
            if not cols:
                continue
            for col, default_expr in (
                ("image_url", "''"),
                ("description", "''"),
                ("images_json", "'[]'"),
            ):
                if col not in cols:
                    conn.execute(
                        text(f"ALTER TABLE {table} ADD COLUMN {col} TEXT NOT NULL DEFAULT {default_expr}")
                    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Create tables and seed initial menu data on startup."""
    Base.metadata.create_all(bind=engine)
    _ensure_extra_columns()
    with SessionLocal() as db:
        seed_menu(db)
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(menu_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Service liveness check."""
    return {"status": "ok", "service": "menu-service"}

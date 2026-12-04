"""Application settings for the menu service."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration loaded from environment variables or defaults."""

    app_name: str = "QISSA Menu Service"
    database_url: str = "sqlite:///./menu.db"
    redis_url: str = "redis://127.0.0.1:6379/0"
    redis_enabled: bool = True
    menu_cache_ttl_seconds: int = 120
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(env_prefix="MENU_", env_file=".env", extra="ignore")


settings = Settings()

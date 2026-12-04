"""Application settings for the notification service."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration loaded from environment variables or defaults."""

    app_name: str = "QISSA Notification Service"
    database_url: str = "sqlite:///./notifications.db"
    rabbitmq_url: str = "amqp://guest:guest@127.0.0.1:5672/"
    rabbitmq_enabled: bool = True
    rabbitmq_exchange: str = "qissa.events"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(env_prefix="NOTIF_", env_file=".env", extra="ignore")


settings = Settings()

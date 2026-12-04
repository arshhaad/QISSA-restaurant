"""Application settings for the order service."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration loaded from environment variables or defaults."""

    app_name: str = "QISSA Order Service"
    database_url: str = "sqlite:///./orders.db"
    notification_service_url: str = "http://127.0.0.1:8007"
    delivery_service_url: str = "http://127.0.0.1:8008"
    rabbitmq_url: str = "amqp://guest:guest@127.0.0.1:5672/"
    rabbitmq_enabled: bool = True
    rabbitmq_exchange: str = "qissa.events"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(env_prefix="ORDER_", env_file=".env", extra="ignore")


settings = Settings()

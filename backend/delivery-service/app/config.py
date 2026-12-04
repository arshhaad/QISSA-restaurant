"""Application settings for the delivery service."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration loaded from environment variables or defaults."""

    app_name: str = "QISSA Delivery Service"
    database_url: str = "sqlite:///./delivery.db"
    order_service_url: str = "http://127.0.0.1:8004"
    rabbitmq_url: str = "amqp://guest:guest@127.0.0.1:5672/"
    rabbitmq_enabled: bool = True
    rabbitmq_exchange: str = "qissa.events"
    default_commission_per_order: float = 40.0
    otp_expire_minutes: int = 5
    dev_return_otp: bool = True
    jwt_secret_key: str = "change-me-in-production-qissa-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ]

    model_config = SettingsConfigDict(env_prefix="DELIVERY_", env_file=".env", extra="ignore")


settings = Settings()

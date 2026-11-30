"""Configuration for upstream microservice URLs and gateway JWT verification."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Service routing URLs and security settings loaded from env or local defaults."""

    app_name: str = "QISSA API Gateway"
    auth_service_url: str = "http://127.0.0.1:8001"
    user_service_url: str = "http://127.0.0.1:8002"
    menu_service_url: str = "http://127.0.0.1:8003"
    order_service_url: str = "http://127.0.0.1:8004"
    payment_service_url: str = "http://127.0.0.1:8006"
    notification_service_url: str = "http://127.0.0.1:8007"
    delivery_service_url: str = "http://127.0.0.1:8008"
    jwt_secret_key: str = "change-me-in-production-qissa-secret"
    jwt_algorithm: str = "HS256"
    enforce_jwt_auth: bool = False
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(env_prefix="GATEWAY_", env_file=".env", extra="ignore")


settings = Settings()

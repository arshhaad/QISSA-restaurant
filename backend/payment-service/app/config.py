"""Application settings for the payment service."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration loaded from environment variables or defaults."""

    app_name: str = "QISSA Payment Service"
    database_url: str = "sqlite:///./payments.db"
    upi_number: str = "9946150870"
    upi_vpa: str = "9946150870@upi"
    upi_merchant_name: str = "QISSA Restaurant"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(env_prefix="PAYMENT_", env_file=".env", extra="ignore")


settings = Settings()

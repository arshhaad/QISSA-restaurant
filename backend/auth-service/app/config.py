"""Application settings for the auth service."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration loaded from environment variables or defaults."""

    app_name: str = "QISSA Auth Service"
    database_url: str = "sqlite:///./auth.db"
    jwt_secret_key: str = "change-me-in-production-qissa-secret"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24  # 24 hours
    otp_expire_minutes: int = 5
    otp_max_attempts: int = 5
    dev_return_otp: bool = True  # Returns OTP in API response for local dev/testing
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    model_config = SettingsConfigDict(env_prefix="AUTH_", env_file=".env", extra="ignore")


settings = Settings()

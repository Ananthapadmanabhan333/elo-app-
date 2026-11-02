import os
from cryptography.fernet import Fernet
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "EPO® Intelligent Elderly Care — Enterprise API"
    VERSION: str = "2.0.0"
    API_V1_STR: str = "/api/v1"

    # Database: Supports PostgreSQL (postgresql+psycopg2://...) with local SQLite fallback for zero-config dev
    POSTGRES_URL: str = os.getenv(
        "DATABASE_URL",
        "sqlite:///./epo_local.db",
    )

    # Redis configuration (falls back to thread-safe in-memory Redis adapter when local Redis daemon is absent)
    REDIS_URL: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")

    # Amazon Cognito Production Identity Provider + Local Development Auth Adapter
    AUTH_PROVIDER_MODE: str = os.getenv("AUTH_PROVIDER_MODE", "local_cognito_adapter")
    COGNITO_REGION: str = os.getenv("COGNITO_REGION", "eu-central-1")
    COGNITO_USER_POOL_ID: str = os.getenv("COGNITO_USER_POOL_ID", "eu-central-1_EPOHealthPool")
    COGNITO_APP_CLIENT_ID: str = os.getenv("COGNITO_APP_CLIENT_ID", "epo-enterprise-web-client")

    # DynamoDB High-Frequency IoT Telemetry Configuration
    DYNAMODB_REGION: str = os.getenv("DYNAMODB_REGION", "ap-south-1")
    DYNAMODB_IOT_TABLE: str = os.getenv("DYNAMODB_IOT_TABLE", "epo_mmwave_radar_telemetry")
    DYNAMODB_ENDPOINT_URL: str | None = os.getenv("DYNAMODB_ENDPOINT_URL", None)

    # Security Secrets
    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY",
        "epo-phase2-super-secret-enterprise-hmac-key-2026-india-eu",
    )
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 120
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14

    # Field-level AES/Fernet encryption key for PII & clinical audit payloads
    ENCRYPTION_KEY: str = os.getenv(
        "ENCRYPTION_KEY",
        Fernet.generate_key().decode("utf-8"),
    )

    # Rate Limiting
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = int(os.getenv("RATE_LIMIT_REQUESTS_PER_MINUTE", "240"))

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()

from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


class Settings(BaseSettings):
    # ----------------------
    # Database
    # ----------------------
    DATABASE_URL: str

    # ----------------------
    # JWT
    # ----------------------
    JWT_SECRET: str
    ALGORITHM: str = "HS256"
    JWT_ISSUER: str = "multi-catalog-service"
    JWT_AUDIENCE: str = "identity-service-catalog"

    # ----------------------
    # RabbitMQ
    # ----------------------
    RABBITMQ_URL: Optional[str] = None

    # ----------------------
    # Redis
    # ----------------------
    REDIS_URL: Optional[str] = None

    # ----------------------
    # Environment
    # ----------------------
    ENVIRONMENT: str = "development"

    # ----------------------
    # Tenant service
    # ----------------------
    TENANT_SERVICE_URL: str = "http://tenant_api:9001"

    model_config = SettingsConfigDict(
        env_file=".env.catalog.ci.example",
        case_sensitive=True
    )

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.ENVIRONMENT == "production":
            if not self.JWT_SECRET:
                raise RuntimeError("⚠️ JWT_SECRET must be defined in production")
            if not self.DATABASE_URL:
                raise RuntimeError("⚠️ DATABASE_URL must be defined in production")


settings = Settings()

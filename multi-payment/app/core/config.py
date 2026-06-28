from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


class Settings(BaseSettings):
    # ----------------------
    # Database
    # ----------------------
    DATABASE_URL: str

    # ----------------------
    # JWT (même secret que multi-user)
    # ----------------------
    JWT_SECRET: str
    ALGORITHM: str = "HS256"
    JWT_ISSUER: str = "multi-user-service"
    JWT_AUDIENCE: str = "identity-service-users"

    # ----------------------
    # RabbitMQ
    # ----------------------
    RABBITMQ_URL: Optional[str] = None

    # ----------------------
    # Payment provider
    # ----------------------
    PAYMENT_PROVIDER: str = "flutterwave"
    FLUTTERWAVE_SECRET_KEY: str = ""
    FLUTTERWAVE_WEBHOOK_SECRET: str = ""
    FLUTTERWAVE_BASE_URL: str = "https://api.flutterwave.com/v3"

    # ----------------------
    # Payment settings
    # ----------------------
    PAYMENT_EXPIRY_MINUTES: int = 30
    FRONTEND_URL: str = "http://localhost:3000"

    # ----------------------
    # CORS
    # ----------------------
    ALLOWED_ORIGINS: list[str] = ["*"]

    # ----------------------
    # Environment
    # ----------------------
    ENVIRONMENT: str = "development"

    model_config = SettingsConfigDict(
        env_file=".env.payment.ci.example",
        case_sensitive=True,
    )

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.ENVIRONMENT == "production":
            if not self.JWT_SECRET:
                raise RuntimeError("JWT_SECRET must be defined in production")
            if not self.DATABASE_URL:
                raise RuntimeError("DATABASE_URL must be defined in production")


settings = Settings()

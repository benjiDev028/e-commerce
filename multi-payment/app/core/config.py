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
    JWT_ISSUER: str = "identity-service"
    JWT_AUDIENCE: str = "identity-service-users"

    # ----------------------
    # RabbitMQ
    # ----------------------
    RABBITMQ_URL: Optional[str] = None

    # ----------------------
    # Payment provider — MaishaPay
    # ----------------------
    PAYMENT_PROVIDER: str = "maishapay"
    MAISHAPAY_PUBLIC_KEY: str = ""
    MAISHAPAY_SECRET_KEY: str = ""
    MAISHAPAY_WEBHOOK_SECRET: str = ""  # secret HMAC pour vérifier les webhooks MaishaPay
    MAISHAPAY_BASE_URL: str = "https://marchand.maishapay.online/api"
    MAISHAPAY_GATEWAY_MODE: int = 0  # 0=sandbox, 1=production

    # ----------------------
    # Payment settings
    # ----------------------
    PAYMENT_EXPIRY_MINUTES: int = 30
    FRONTEND_URL: str = "http://localhost:3000"

    # ----------------------
    # Payment link (PAY_ON_DELIVERY)
    # ----------------------
    MAISHAPAY_CHECKOUT_URL: str = "https://maishapay.online/payment/vers1.0/merchant/checkout"
    PAYMENT_LINK_BASE_URL: str = "http://localhost:9006"   # URL publique du service payment
    PAYMENT_LINK_EXPIRY_DAYS: int = 7

    # ----------------------
    # Notification service (pour publier NotificationRequest)
    # ----------------------
    NOTIFICATION_EXCHANGE: str = "notification.events"
    NOTIFICATION_ROUTING_KEY: str = "notification.requested"

    # ----------------------
    # Services internes
    # ----------------------
    TENANT_URL: str = "http://multi_tenant:9001"

    # ----------------------
    # Finance / Commission
    # ----------------------
    PLATFORM_COMMISSION_PCT: float = 8.0   # % prélevé sur chaque vente
    MAISHAPAY_FEE_PCT: float = 3.5         # % de frais MaishaPay absorbés par la plateforme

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
        extra="ignore",
    )

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.ENVIRONMENT == "production":
            if not self.JWT_SECRET:
                raise RuntimeError("JWT_SECRET must be defined in production")
            if not self.DATABASE_URL:
                raise RuntimeError("DATABASE_URL must be defined in production")


settings = Settings()

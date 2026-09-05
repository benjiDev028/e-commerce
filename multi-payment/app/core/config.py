from pydantic import AliasChoices, Field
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
    # CORS
    # ----------------------
    ALLOWED_ORIGINS: list[str] = ["*"]

    # ----------------------
    # Environment (accepte ENV ou ENVIRONMENT)
    # ----------------------
    ENVIRONMENT: str = Field(default="development", validation_alias=AliasChoices("ENVIRONMENT", "ENV"))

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
            if not self.MAISHAPAY_WEBHOOK_SECRET:
                # Fail-closed : sans secret, les webhooks MaishaPay seraient
                # rejetés (voir verify_webhook_signature) → refuser de démarrer.
                raise RuntimeError(
                    "MAISHAPAY_WEBHOOK_SECRET must be defined in production"
                )
            # Clés marchand obligatoires en production. Sans elles, le client
            # MaishaPay bascule en demo-mode et marque TOUS les paiements
            # MOBILE_MONEY "PAID" sans aucun transfert réel (is_demo_mode).
            _placeholders = {
                "",
                "change_me",
                "changeme",
                "<remplacer-par-la-vraie-cle-publique>",
                "<remplacer-par-la-vraie-cle-secrete>",
            }
            if self.MAISHAPAY_PUBLIC_KEY.strip() in _placeholders:
                raise RuntimeError(
                    "MAISHAPAY_PUBLIC_KEY must be set to a real key in production"
                )
            if self.MAISHAPAY_SECRET_KEY.strip() in _placeholders:
                raise RuntimeError(
                    "MAISHAPAY_SECRET_KEY must be set to a real key in production"
                )


settings = Settings()

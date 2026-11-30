from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


class Settings(BaseSettings):
    """
    Configuration globale du microservice.
    Toutes les variables doivent être fournies via l'environnement 
    """

    # ----------------------
    # Database
    # ----------------------
    DATABASE_URL: str  

    # ----------------------
    # JWT
    # ----------------------
    JWT_SECRET: str  # utilisé pour JWT
    ALGORITHM: str = "HS256"
    JWT_ISSUER: str = "multi-user-service"
    JWT_AUDIENCE: str = "identity-service-users"

    # ----------------------
    # Durée de vie des jetons, en SECONDES (900 = 15 min, 604800 = 7 jours)
    # ----------------------
    ACCESS_TOKEN_TTL: int = Field(gt=0, le=86400)
    REFRESH_TOKEN_TTL: int = Field(gt=0, le=90 * 86400)

    # ----------------------
    # RabbitMQ
    # ----------------------
    RABBITMQ_URL: Optional[str] = None

    # ----------------------
    # Notification service
    # ----------------------
    PROJECT_NAME: str = "multi-user"
    NOTIFICATION_URL: str = "http://multi_notification:9005/v1"
    NOTIFICATION_ENABLED: bool = True
    NOTIFICATION_FAIL_OPEN: bool = True
    NOTIFICATION_TIMEOUT_SECONDS: float = 5.0
    NOTIFICATION_LOCALE: str = "fr"
    NOTIFICATION_API_KEY: str = ""

    # ----------------------
    # Relances email (panier abandonné, alertes favoris)
    # ----------------------
    CART_SERVICE_URL: str = "http://multi_cart_api:9003"
    CATALOG_SERVICE_URL: str = "http://multi_catalog_api:9002"
    TENANT_SERVICE_URL: str = "http://tenant_api:9001"
    # Secret partagé des endpoints /internal des autres services
    INTERNAL_API_KEY: str = ""
    ENGAGEMENT_JOBS_ENABLED: bool = True
    ENGAGEMENT_INTERVAL_MINUTES: int = 60

    # ----------------------
    # Redis
    # ----------------------
    REDIS_URL: Optional[str] = None

    # ----------------------
    # CORS
    # ----------------------
    ALLOWED_ORIGINS: list[str] = ["http://localhost:9005"]

    # ----------------------
    # Environment
    # ----------------------
    # Accepte ENVIRONMENT ou ENV (les .env de prod utilisent ENV=production)
    ENVIRONMENT: str = Field(default="development", validation_alias=AliasChoices("ENVIRONMENT", "ENV"))

    # ----------------------
    # Pydantic configuration
    # ----------------------
    model_config = SettingsConfigDict(
        env_file=".env.user.ci.example",
        case_sensitive=True
    )

    # ----------------------
    # Validation des variables critiques
    # ----------------------
    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.ENVIRONMENT == "production":
            if not self.JWT_SECRET:
                raise RuntimeError("⚠️ SECRET_KEY must be defined in production")
            if not self.DATABASE_URL:
                raise RuntimeError("⚠️ DATABASE_URL must be defined in production")


# Instanciation globale pour le projet
settings = Settings()

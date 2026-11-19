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
    # Redis partagé : jetons fermés avant expiration (app/core/token_revocation.py)
    REDIS_URL: Optional[str] = None
    ALGORITHM: str = "HS256"
    JWT_ISSUER: str = "multi-tenant-service"
    JWT_AUDIENCE: str = "identity-service-tenants"

   
    # ----------------------
    # RabbitMQ
    # ----------------------
    RABBITMQ_URL: Optional[str] = None

    # ----------------------
    # Upload
    # ----------------------
    UPLOAD_DIR: str = "/app/uploads"
    # Pièces d'identité : hors de /uploads (servi publiquement), lues via endpoint admin
    PRIVATE_UPLOAD_DIR: str = "/app/private_uploads"

    # ----------------------
    # CORS
    # ----------------------
    ALLOWED_ORIGINS: list[str] = ["http://localhost:9005"]

    # ----------------------
    # Environment
    # ----------------------
    # Accepte ENVIRONMENT ou ENV (les .env de prod utilisent ENV=production)
    ENVIRONMENT: str = Field(default="development", validation_alias=AliasChoices("ENVIRONMENT", "ENV"))
    # Clé partagée pour les appels service-to-service (/notification-contact)
    INTERNAL_API_KEY: str = ""
    PROJECT_NAME: str = "multi-tenant"
    NOTIFICATION_URL: str = "http://multi_notification:9005/v1"
    NOTIFICATION_ENABLED: bool = True
    NOTIFICATION_TIMEOUT_SECONDS: float = 5.0
    NOTIFICATION_LOCALE: str = "fr"
    NOTIFICATION_API_KEY: str = ""
    # Alertes internes (nouvelle candidature…) : adresse admin@ (alias vers l'équipe)
    ADMIN_ALERT_EMAILS: list[str] = ["admin@zariha.com"]
    USER_URL: str = "http://multi_user:9000/v1"
    # Vérifications avant de fermer une boutique (argent dû, commandes en cours)
    ORDER_URL: str = "http://order_api:9004"
    PAYMENT_URL: str = "http://payment_api:9006"
    CATALOG_URL: str = "http://catalog_api:9002"
    USER_SERVICE_JWT_ISSUER: str = "identity-service"
    USER_SERVICE_JWT_AUDIENCE: str = "identity-service-users"

    # ----------------------
    # Pydantic configuration
    # ----------------------
    model_config = SettingsConfigDict(
        env_file=".env.tenant.ci.example",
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

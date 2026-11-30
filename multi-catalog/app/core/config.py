from pydantic import AliasChoices, Field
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
    # CORS
    # ----------------------
    ALLOWED_ORIGINS: list[str] = ["http://localhost:9005"]

    # ----------------------
    # Environment (accepte ENV ou ENVIRONMENT)
    # ----------------------
    ENVIRONMENT: str = Field(default="development", validation_alias=AliasChoices("ENVIRONMENT", "ENV"))

    # ----------------------
    # Tenant service
    # ----------------------
    TENANT_SERVICE_URL: str = "http://tenant_api:9001"

    # ----------------------
    # Order service (vérification « achat livré » avant un avis)
    # ----------------------
    ORDER_SERVICE_URL: str = "http://multi_order_api:9004"

    # ----------------------
    # Secret partagé pour les endpoints /internal (service-to-service)
    # Comparé en constant-time ; obligatoire en production.
    # ----------------------
    INTERNAL_API_KEY: str = ""

    # ----------------------
    # Notifications (alertes stock bas / rupture aux boutiquaires)
    # ----------------------
    PROJECT_NAME: str = "multi-catalog"
    NOTIFICATION_URL: str = "http://multi_notification:9005/v1"
    NOTIFICATION_ENABLED: bool = True
    NOTIFICATION_TIMEOUT_SECONDS: float = 5.0
    NOTIFICATION_LOCALE: str = "fr"
    NOTIFICATION_API_KEY: str = ""

    # ----------------------
    # URL publique du service catalog (pour construire les URLs d'images locales)
    # En local : http://localhost:9002 | En prod : l'adresse du serveur via variable d'env
    # ----------------------
    REACT_APP_CATALOG_URL: str = "http://localhost:9002"

    # ----------------------
    # SEO : adresse publique du site (liens canoniques, sitemap, aperçus WhatsApp)
    # et page d'accueil du frontend dans laquelle les balises sont injectées.
    # ----------------------
    PUBLIC_SITE_URL: str = "http://localhost:9005"
    WWW_INDEX_URL: str = "http://multi_www/index.html"
    # False en environnement de test (QA) : aucune page n'est référencée par Google
    SEO_INDEXABLE: bool = True

    # ----------------------
    # Stockage local (dev) → S3 en prod
    # ----------------------
    UPLOAD_DIR: str = "/app/uploads"

    # ----------------------
    # AWS S3
    # ----------------------
    AWS_S3_BUCKET: Optional[str] = None
    AWS_S3_REGION: str = "eu-west-3"
    AWS_ACCESS_KEY_ID: Optional[str] = None
    AWS_SECRET_ACCESS_KEY: Optional[str] = None
    # CDN CloudFront devant le bucket (ex: https://xxx.cloudfront.net)
    AWS_CLOUDFRONT_URL: Optional[str] = None
    # Domaines autorisés pour les URLs d'images (suffixes)
    ALLOWED_IMAGE_DOMAINS: list[str] = ["amazonaws.com", "cloudfront.net"]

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
            if not self.INTERNAL_API_KEY:
                # Fail-closed : sans clé, tous les appels /internal seraient rejetés.
                raise RuntimeError("⚠️ INTERNAL_API_KEY must be defined in production")


settings = Settings()

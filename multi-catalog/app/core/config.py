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
    # Environment
    # ----------------------
    ENVIRONMENT: str = "development"

    # ----------------------
    # Tenant service
    # ----------------------
    TENANT_SERVICE_URL: str = "http://tenant_api:9001"

    # ----------------------
    # URL publique du service catalog (pour construire les URLs d'images locales)
    # En local : http://localhost:9002 | En prod : l'adresse du serveur via variable d'env
    # ----------------------
    REACT_APP_CATALOG_URL: str = "http://localhost:9002"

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


settings = Settings()

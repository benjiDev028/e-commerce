from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_DEFAULT = "changeme-in-production"


class Settings(BaseSettings):
    project_name: str = "multi-cart"
    database_url: str = "postgresql+asyncpg://multi:multi_password@localhost/multi_cart"
    jwt_secret_key: str = Field(default=_INSECURE_DEFAULT, alias="JWT_SECRET")
    # Redis partagé : jetons fermés avant expiration (app/core/token_revocation.py)
    redis_url: str | None = Field(default=None, alias="REDIS_URL")
    jwt_algorithm: str = Field(default="HS256", alias="ALGORITHM")
    access_token_expire_minutes: int = 60
    log_level: str = "INFO"

    # JWT
    jwt_issuer: str = Field(default="identity-service", alias="JWT_ISSUER")
    jwt_audience: str = Field(default="identity-service-users", alias="JWT_AUDIENCE")
    catalog_url: str = Field(default="http://multi_catalog:9002/v1", alias="CATALOG_URL")
    tenant_url: str = Field(default="http://multi_tenant:9001/v1", alias="TENANT_URL")
    order_url: str = Field(default="http://multi_order:9004", alias="ORDER_URL")
    service_jwt_secret: str = Field(default=_INSECURE_DEFAULT, alias="SERVICE_JWT_SECRET")
    service_jwt_issuer: str = Field(default="cart-service", alias="SERVICE_JWT_ISSUER")
    service_jwt_audience: str = Field(default="multi-order-service", alias="SERVICE_JWT_AUDIENCE")

    # Secret partagé pour les endpoints /internal du service catalog
    internal_api_key: str = Field(default="", alias="INTERNAL_API_KEY")

    # CORS
    allowed_origins: list[str] = Field(default=["http://localhost:9005"], alias="ALLOWED_ORIGINS")

    # Environment (accepte ENV ou ENVIRONMENT)
    environment: str = Field(default="development", validation_alias=AliasChoices("ENVIRONMENT", "ENV"))

    model_config = SettingsConfigDict(
        env_file=".env.cart.ci.example",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    @model_validator(mode="after")
    def check_secrets_in_production(self) -> "Settings":
        if self.environment == "production":
            if self.jwt_secret_key == _INSECURE_DEFAULT:
                raise ValueError("JWT_SECRET must be set to a secure value in production")
            if self.service_jwt_secret == _INSECURE_DEFAULT:
                raise ValueError("SERVICE_JWT_SECRET must be set to a secure value in production")
        return self


settings = Settings()

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    project_name: str = "multi-order"
    database_url: str = "postgresql+asyncpg://multi:multi_password@localhost/multi_order"
    jwt_secret_key: str = Field(default="changeme-in-production", alias="JWT_SECRET")
    jwt_algorithm: str = Field(default="HS256", alias="ALGORITHM")
    jwt_issuer: str = Field(default="identity-service", alias="JWT_ISSUER")
    jwt_audience: str = Field(default="identity-service-users", alias="JWT_AUDIENCE")
    service_jwt_secret: str = Field(default="changeme-in-production", alias="SERVICE_JWT_SECRET")
    service_jwt_issuer: str = Field(default="cart-service", alias="SERVICE_JWT_ISSUER")
    service_jwt_audience: str = Field(default="multi-order-service", alias="SERVICE_JWT_AUDIENCE")
    allowed_origins: list[str] = Field(default=["http://localhost:9005"], alias="ALLOWED_ORIGINS")
    rabbitmq_url: str = Field(default="", alias="RABBITMQ_URL")
    log_level: str = "INFO"
    environment: str = "development"
    notification_url: str = "http://multi_notification:9005/v1"
    notification_enabled: bool = True
    notification_timeout_seconds: float = 5.0
    notification_locale: str = "fr"
    catalog_public_url: str = "http://localhost:9002"
    tenant_url: str = "http://multi_tenant:9001/v1"
    user_url: str = "http://multi_user:9000/v1"
    user_service_jwt_issuer: str = "identity-service"
    user_service_jwt_audience: str = "identity-service-users"

    model_config = SettingsConfigDict(
        env_file=".env.order.ci.example",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )


settings = Settings()

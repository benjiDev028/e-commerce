from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    project_name: str = "multi-cart"
    database_url: str = "postgresql+asyncpg://multi:multi_password@localhost/multi_cart"
    jwt_secret_key: str = Field(default="changeme-in-production", alias="JWT_SECRET")
    jwt_algorithm: str = Field(default="HS256", alias="ALGORITHM")
    access_token_expire_minutes: int = 60
    log_level: str = "INFO"

    # JWT
    jwt_issuer: str = Field(default="identity-service", alias="JWT_ISSUER")
    jwt_audience: str = Field(default="identity-service-users", alias="JWT_AUDIENCE")
    catalog_url: str = Field(default="http://multi_catalog:9002/v1", alias="CATALOG_URL")
    tenant_url: str = Field(default="http://multi_tenant:9001/v1", alias="TENANT_URL")
    order_url: str = Field(default="http://multi_order:9004", alias="ORDER_URL")
    service_jwt_secret: str = Field(default="changeme-in-production", alias="SERVICE_JWT_SECRET")
    service_jwt_issuer: str = Field(default="cart-service", alias="SERVICE_JWT_ISSUER")
    service_jwt_audience: str = Field(default="multi-order-service", alias="SERVICE_JWT_AUDIENCE")

    # CORS
    allowed_origins: list[str] = Field(default=["http://localhost:9005"], alias="ALLOWED_ORIGINS")

    # Environment
    environment: str = "development"

    model_config = SettingsConfigDict(
        env_file=".env.cart.ci.example",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )


settings = Settings()

from pydantic_settings import BaseSettings


class Settings(BaseSettings):

    DATABASE_URL: str
    JWT_SECRET: str

    ACCESS_TOKEN_TTL: int
    REFRESH_TOKEN_TTL: int

    JWT_ISSUER: str

    RABBITMQ_URL: str | None = None

    ENVIRONMENT: str = "development"

    class Config:
        env_file = ".env"


settings = Settings()


if settings.ENVIRONMENT == "production":

    if not settings.JWT_SECRET:
        raise RuntimeError("JWT_SECRET must be defined")

    if not settings.DATABASE_URL:
        raise RuntimeError("DATABASE_URL must be defined")
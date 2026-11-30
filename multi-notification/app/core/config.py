from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    project_name: str = "multi-notification"
    environment: str = "development"
    log_level: str = "INFO"

    database_url: str = "postgresql+asyncpg://multi:multi_password@localhost/multi_notification"

    rabbitmq_url: str = "amqp://guest:guest@localhost:5672/"
    rabbitmq_exchange: str = "notification.events"
    rabbitmq_retry_exchange: str = "notification.retry"
    rabbitmq_dlx_exchange: str = "notification.dlx"
    rabbitmq_queue: str = "notification.requests"
    rabbitmq_retry_queue: str = "notification.requests.retry"
    rabbitmq_dlq: str = "notification.requests.dlq"
    rabbitmq_routing_key: str = "notification.requested"
    rabbitmq_prefetch_count: int = 10
    retry_delay_ms: int = 30_000
    max_delivery_attempts: int = 5

    template_dir: Path = Field(default=BASE_DIR / "app" / "templates")
    default_locale: str = "fr"
    # Variables communes à tous les emails (liens, pied de page)
    brand_name: str = "Zariha"
    site_url: str = "http://localhost:3000"
    support_email: str = ""            # clients (support@)
    seller_support_email: str = ""     # vendeurs (owner@) ; vide = support_email
    refund_email: str = ""             # réclamations et remboursements (refund@) ; vide = support_email
    admin_email: str = ""              # alertes internes (admin@) ; vide = support_email

    email_provider: str = "log"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_use_tls: bool = True
    smtp_from_email: str = "no-reply@example.com"
    smtp_from_name: str = "Zariha"
    smtp_timeout_seconds: float = 10.0
    # Environnement de test (QA) : tous les e-mails partent vers cette adresse,
    # jamais vers les vrais destinataires. Vide en production.
    email_redirect_to: str = ""

    sms_provider: str = "log"
    africastalking_username: str | None = None
    africastalking_api_key: str | None = None
    africastalking_sender_id: str | None = None
    africastalking_base_url: str = "https://api.africastalking.com/version1"
    africastalking_timeout_seconds: float = 10.0

    # Cle d'API partagee exigee par les consommateurs du service (header X-API-Key).
    # En production (environment == "production") elle est OBLIGATOIRE : sinon le
    # service refuse toute requete (fail-closed). En developpement, absent => fail-open.
    notification_api_key: str | None = None

    model_config = SettingsConfigDict(
        env_file=".env.notification.ci.example",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )


settings = Settings()

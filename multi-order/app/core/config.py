from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_DEFAULT = "changeme-in-production"


class Settings(BaseSettings):
    project_name: str = "multi-order"
    database_url: str = "postgresql+asyncpg://multi:multi_password@localhost/multi_order"
    jwt_secret_key: str = Field(default="changeme-in-production", alias="JWT_SECRET")
    # Redis partagé : jetons fermés avant expiration (app/core/token_revocation.py)
    redis_url: str | None = Field(default=None, alias="REDIS_URL")
    jwt_algorithm: str = Field(default="HS256", alias="ALGORITHM")
    jwt_issuer: str = Field(default="identity-service", alias="JWT_ISSUER")
    jwt_audience: str = Field(default="identity-service-users", alias="JWT_AUDIENCE")
    service_jwt_secret: str = Field(default="changeme-in-production", alias="SERVICE_JWT_SECRET")
    service_jwt_issuer: str = Field(default="cart-service", alias="SERVICE_JWT_ISSUER")
    service_jwt_audience: str = Field(default="multi-order-service", alias="SERVICE_JWT_AUDIENCE")

    # Secret partagé pour les endpoints /internal du service catalog
    internal_api_key: str = Field(default="", alias="INTERNAL_API_KEY")
    allowed_origins: list[str] = Field(default=["http://localhost:9005"], alias="ALLOWED_ORIGINS")
    rabbitmq_url: str = Field(default="", alias="RABBITMQ_URL")

    # ── Expiration des commandes PAY_NOW jamais payées ──────────────────────
    # Le worker d'expiration annule les commandes PENDING + UNPAID/PENDING et
    # restaure le stock après ORDER_EXPIRY_MINUTES. Scan toutes les
    # ORDER_EXPIRY_SCAN_SECONDS.
    order_expiry_minutes: int = Field(default=60, alias="ORDER_EXPIRY_MINUTES")
    order_expiry_scan_seconds: int = Field(default=300, alias="ORDER_EXPIRY_SCAN_SECONDS")
    # Commande payée non confirmée par la boutique : rappel au vendeur, puis alerte admin
    order_confirm_reminder_hours: int = Field(default=24, alias="ORDER_CONFIRM_REMINDER_HOURS")
    order_confirm_admin_alert_hours: int = Field(default=48, alias="ORDER_CONFIRM_ADMIN_ALERT_HOURS")
    # Paiement encore « en attente » chez MaishaPay : la commande n'est pas annulée
    # avant ce délai (le client peut valider son PIN en retard).
    order_payment_pending_max_hours: int = Field(default=6, alias="ORDER_PAYMENT_PENDING_MAX_HOURS")
    # Réclamation (remboursement) possible pendant ce délai après la livraison —
    # aligné sur la retenue des fonds vendeur (payout_hold_days côté payment).
    refund_claim_days: int = Field(default=7, alias="REFUND_CLAIM_DAYS")
    # Photos des réclamations : hors /uploads public, lues via l'API uniquement.
    private_upload_dir: str = Field(default="/app/private_uploads", alias="PRIVATE_UPLOAD_DIR")
    log_level: str = "INFO"
    environment: str = Field(default="development", validation_alias=AliasChoices("ENVIRONMENT", "ENV"))
    notification_url: str = "http://multi_notification:9005/v1"
    notification_enabled: bool = True
    notification_timeout_seconds: float = 5.0
    notification_locale: str = "fr"
    # Alertes internes (nouvelle réclamation…) : adresse admin@ (alias vers l'équipe)
    admin_alert_emails: list[str] = Field(default=["admin@zariha.com"], alias="ADMIN_ALERT_EMAILS")
    # Nouvelle réclamation client : adresse refund@ (alias vers l'équipe)
    refund_alert_emails: list[str] = Field(default=["refund@zariha.com"], alias="REFUND_ALERT_EMAILS")
    notification_api_key: str = Field(default="", alias="NOTIFICATION_API_KEY")
    catalog_public_url: str = "http://localhost:9002"
    # Site public : QR code et lien de vérification imprimés sur les factures
    site_url: str = Field(default="http://localhost:3000", alias="SITE_URL")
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

    @model_validator(mode="after")
    def check_secrets_in_production(self) -> "Settings":
        if self.environment.lower() in ("production", "prod"):
            if self.jwt_secret_key == _INSECURE_DEFAULT:
                raise ValueError("JWT_SECRET must be set to a secure value in production")
            if self.service_jwt_secret == _INSECURE_DEFAULT:
                raise ValueError("SERVICE_JWT_SECRET must be set to a secure value in production")
        return self


settings = Settings()

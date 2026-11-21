from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


class Settings(BaseSettings):
    # ----------------------
    # Database
    # ----------------------
    DATABASE_URL: str

    # ----------------------
    # JWT (même secret que multi-user)
    # ----------------------
    JWT_SECRET: str
    # Redis partagé : jetons fermés avant expiration (app/core/token_revocation.py)
    REDIS_URL: Optional[str] = None
    ALGORITHM: str = "HS256"
    JWT_ISSUER: str = "identity-service"
    JWT_AUDIENCE: str = "identity-service-users"

    # ----------------------
    # RabbitMQ
    # ----------------------
    RABBITMQ_URL: Optional[str] = None

    # ----------------------
    # Payment provider — MaishaPay
    # ----------------------
    PAYMENT_PROVIDER: str = "maishapay"
    MAISHAPAY_PUBLIC_KEY: str = ""
    MAISHAPAY_SECRET_KEY: str = ""
    MAISHAPAY_BASE_URL: str = "https://marchand.maishapay.online/api"
    MAISHAPAY_GATEWAY_MODE: int = 0  # 0=sandbox, 1=production
    # Exception explicite (QA) : production avec MaishaPay en mode test autorisée
    MAISHAPAY_ALLOW_SANDBOX: bool = False
    # Transaction Lookup — doc MaishaPay §3 : POST /transaction/rest/v2/check.
    # Avec ?useRef=1, envoyez transactionId = NOTRE ref (originatingTransactionId).
    # Si le lookup échoue, les callbacks GET carte ne marquent PAS PAID (sécurité).
    MAISHAPAY_LOOKUP_PATH: str = "/transaction/rest/v2/check"

    # ----------------------
    # Payment settings
    # ----------------------
    PAYMENT_EXPIRY_MINUTES: int = 30
    FRONTEND_URL: str = "http://localhost:3000"

    # ----------------------
    # Payment link (PAY_ON_DELIVERY)
    # ----------------------
    PAYMENT_LINK_BASE_URL: str = "http://localhost:9006"   # URL publique du service payment
    PAYMENT_LINK_EXPIRY_DAYS: int = 7      # compté à partir de la livraison
    # Relances du client (jours après la livraison) tant que la commande n'est pas payée
    PAYMENT_REMINDER_DAYS: list[int] = [1, 3]
    # Intervalle (s) entre deux Transaction Lookup d'un même paiement PENDING
    # (réconciliation) — évite de marteler MaishaPay à chaque poll de 5s.
    RECONCILE_INTERVAL_SECONDS: int = 20
    # Réconciliation en arrière-plan : cycle, et âge max des paiements PENDING vérifiés
    RECONCILE_LOOP_SECONDS: int = 30
    RECONCILE_MAX_AGE_DAYS: int = 10

    # ----------------------
    # Notification service (pour publier NotificationRequest)
    # ----------------------
    NOTIFICATION_EXCHANGE: str = "notification.events"
    NOTIFICATION_ROUTING_KEY: str = "notification.requested"

    # ----------------------
    # Services internes
    # ----------------------
    TENANT_URL: str = "http://multi_tenant:9001/v1"  # routes tenant sous /v1
    # Montant/devise d'un paiement lus chez order (/internal, clé partagée)
    ORDER_URL: str = "http://order_api:9004"
    INTERNAL_API_KEY: str = ""

    # ----------------------
    # Commissions (en %, ex. 8 = 8 %)
    # ----------------------
    PLATFORM_COMMISSION_PCT: float = 8.0
    MAISHAPAY_FEE_PCT: float = 3.0
    # Frais payés par le client (grille fee_schedules, modifiable par l'admin) :
    # repli seulement si la table est vide.
    CLIENT_FEE_DEFAULT_MAISHAPAY_PCT: float = 3.5
    CLIENT_FEE_DEFAULT_ZARIHA_PCT: float = 0.0
    # Fréquence du règlement (déblocage des fonds, paiements en espèces)
    SETTLEMENT_INTERVAL_SECONDS: int = 180
    # Anti double débit : MaishaPay n'annule pas une ancienne demande. Une nouvelle
    # tentative n'est lancée que si MaishaPay dit les précédentes échouées ; une
    # tentative restée « en attente » est tenue pour morte après ce délai (secours).
    PAYMENT_ATTEMPT_MAX_OPEN_MINUTES: int = 30
    PAYMENT_CARD_PAGE_MAX_OPEN_MINUTES: int = 15
    # Réponse MaishaPay perdue au lancement (délai dépassé) : demande peut-être
    # jamais créée → libérée plus tôt si elle reste « en attente ».
    PAYMENT_UNCONFIRMED_ATTEMPT_MINUTES: int = 10
    # Alertes internes (double débit, demande de versement) : admin@ (alias vers l'équipe).
    # JSON : ["a@x.com","b@x.com"]. [] = pas d'alerte.
    ADMIN_ALERT_EMAILS: list[str] = ["admin@zariha.com"]
    # Rattrapage des paiements PAID non comptabilisés : jamais avant cette date
    # (exclut les paiements sandbox de juillet 2026, volontairement non comptés).
    FINANCE_HEAL_SINCE: str = "2026-10-04T00:00:00+00:00"

    # ----------------------
    # CORS
    # ----------------------
    ALLOWED_ORIGINS: list[str] = ["http://localhost:9005"]

    # ----------------------
    # Environment (accepte ENV ou ENVIRONMENT)
    # ----------------------
    ENVIRONMENT: str = Field(default="development", validation_alias=AliasChoices("ENVIRONMENT", "ENV"))

    model_config = SettingsConfigDict(
        env_file=".env.payment.ci.example",
        case_sensitive=True,
        extra="ignore",
    )

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        if self.ENVIRONMENT == "production":
            if not self.JWT_SECRET:
                raise RuntimeError("JWT_SECRET must be defined in production")
            if not self.DATABASE_URL:
                raise RuntimeError("DATABASE_URL must be defined in production")
            # Clés marchand obligatoires en production. Sans elles, le client
            # MaishaPay bascule en demo-mode et marque TOUS les paiements
            # MOBILE_MONEY "PAID" sans aucun transfert réel (is_demo_mode).
            _placeholders = {
                "",
                "change_me",
                "changeme",
                "<remplacer-par-la-vraie-cle-publique>",
                "<remplacer-par-la-vraie-cle-secrete>",
            }
            if self.MAISHAPAY_PUBLIC_KEY.strip() in _placeholders:
                raise RuntimeError(
                    "MAISHAPAY_PUBLIC_KEY must be set to a real key in production"
                )
            if self.MAISHAPAY_SECRET_KEY.strip() in _placeholders:
                raise RuntimeError(
                    "MAISHAPAY_SECRET_KEY must be set to a real key in production"
                )
            # Mode test MaishaPay = aucun argent réel encaissé : interdit en
            # production, sauf exception explicite (environnement QA).
            if int(self.MAISHAPAY_GATEWAY_MODE) != 1 and not self.MAISHAPAY_ALLOW_SANDBOX:
                raise RuntimeError(
                    "MAISHAPAY_GATEWAY_MODE must be 1 (live) in production "
                    "(set MAISHAPAY_ALLOW_SANDBOX=1 for a QA environment)"
                )


settings = Settings()

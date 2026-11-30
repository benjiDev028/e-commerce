from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.finance_router import router as finance_router
from app.api.fee_router import router as fee_router
from app.api.internal_router import router as internal_router
from app.api.payment_router import router as payment_router
from app.core.auth_middleware import AuthLoggingMiddleware
from app.core.config import settings
from app.core.events import start_consumer, stop_consumer
from app.core.logging import setup_logging

# Swagger / OpenAPI désactivés en production (surface d'attaque, cartographie des routes).
_IS_PROD = str(settings.ENVIRONMENT).lower() in ("production", "prod")


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_consumer()
    yield
    await stop_consumer()


def create_app() -> FastAPI:
    setup_logging()
    app = FastAPI(
        title="multi-payment service", lifespan=lifespan,
        docs_url=None if _IS_PROD else "/docs",
        redoc_url=None if _IS_PROD else "/redoc",
        openapi_url=None if _IS_PROD else "/openapi.json",
    )

    class SecurityHeadersMiddleware(BaseHTTPMiddleware):
        async def dispatch(self, request, call_next):
            response = await call_next(request)
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["X-XSS-Protection"] = "1; mode=block"
            response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
            return response

    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(AuthLoggingMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.ALLOWED_ORIGINS,
        # Jeton en en-tête Authorization, pas de cookie : pas d'identifiants CORS
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/v1/health", tags=["health"])
    async def v1_health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(payment_router)
    app.include_router(internal_router)
    # Finance (fix #3) : routes admin + owner finance, protégées par
    # require_roles/require_owner_tenant (résolution serveur, IDOR C1).
    app.include_router(finance_router)
    # Frais payés par le client (taux publics + grille admin)
    app.include_router(fee_router)
    return app


app = create_app()

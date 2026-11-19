from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.v1.admin_order_router import router as admin_order_router
from app.api.v1.internal_router import router as internal_router
from app.api.v1.order_router import router as order_router
from app.api.v1.refund_router import router as refund_router
from app.core.auth_middleware import AuthMiddleware
from app.core.config import settings
from app.core.events import start_consumer, stop_consumer
from app.core.logging import configure_logging
from app.core.order_expiry_worker import start_worker, stop_worker

# Swagger / OpenAPI désactivés en production (surface d'attaque, cartographie des routes).
_IS_PROD = str(settings.environment).lower() in ("production", "prod")


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_consumer()
    start_worker()
    yield
    await stop_worker()
    await stop_consumer()


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(
        title="multi-order service", lifespan=lifespan,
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
    app.add_middleware(AuthMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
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

    # Avant order_router : /orders/guest/refund-request ne doit pas tomber sur /orders/{order_id}/…
    app.include_router(refund_router)
    app.include_router(order_router)
    app.include_router(admin_order_router)
    app.include_router(internal_router)
    return app


app = create_app()

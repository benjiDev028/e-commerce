import asyncio
import secrets
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.v1.cart_router import router as cart_router
from app.api.v1.internal_router import router as internal_router
from app.core import fee_rates
from app.core.config import settings
from app.core.logging import configure_logging

# Swagger / OpenAPI désactivés en production (surface d'attaque, cartographie des routes).
_IS_PROD = str(settings.environment).lower() in ("production", "prod")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Taux des frais client (prix affichés frais inclus), relus chez payment
    task = asyncio.create_task(fee_rates.refresh_loop())
    yield
    task.cancel()


def create_app() -> FastAPI:
    configure_logging()

    app = FastAPI(
        lifespan=lifespan,

        title="multi-cart service",

        docs_url=None if _IS_PROD else "/docs",

        redoc_url=None if _IS_PROD else "/redoc",

        openapi_url=None if _IS_PROD else "/openapi.json",

    )

    class SecurityHeadersMiddleware(BaseHTTPMiddleware):
        async def dispatch(self, request, call_next):
            request_id = request.headers.get("X-Request-ID") or secrets.token_hex(16)
            response = await call_next(request)
            response.headers["X-Request-ID"] = request_id
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["X-XSS-Protection"] = "1; mode=block"
            response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
            return response

    app.add_middleware(SecurityHeadersMiddleware)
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

    app.include_router(cart_router)
    app.include_router(internal_router)

    return app


app = create_app()
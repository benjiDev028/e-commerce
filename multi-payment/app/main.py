from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from app.api.payment_router import router as payment_router
from app.core.auth_middleware import AuthLoggingMiddleware
from app.core.config import settings
from app.core.events import start_consumer, stop_consumer
from app.core.logging import setup_logging


@asynccontextmanager
async def lifespan(app: FastAPI):
    start_consumer()
    yield
    await stop_consumer()


def create_app() -> FastAPI:
    setup_logging()
    app = FastAPI(title="multi-payment service", lifespan=lifespan)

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
        allow_credentials=True,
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
    return app


app = create_app()

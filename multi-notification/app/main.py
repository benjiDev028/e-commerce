from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.notification_router import router as notification_router
from app.core.config import settings
from app.core.logging import configure_logging

# Swagger / OpenAPI désactivés en production (surface d'attaque, cartographie des routes).
_IS_PROD = str(settings.environment).lower() in ("production", "prod")


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(
        title="multi-notification service",
        docs_url=None if _IS_PROD else "/docs",
        redoc_url=None if _IS_PROD else "/redoc",
        openapi_url=None if _IS_PROD else "/openapi.json",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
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

    app.include_router(notification_router)
    return app


app = create_app()

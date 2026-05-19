from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.admin_order_router import router as admin_order_router
from app.api.v1.order_router import router as order_router
from app.core.auth_middleware import AuthMiddleware
from app.core.logging import configure_logging


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(title="multi-order service")
    app.add_middleware(AuthMiddleware)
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

    app.include_router(order_router)
    app.include_router(admin_order_router)
    return app


app = create_app()

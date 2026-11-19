
# app/main.py
import os
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.logging import setup_logging, get_logger
from app.api.tenant_router import router as tenant_router
from app.api.admin_router import router as admin_router
from app.api.shop_application_router import router as shop_application_router
from app.api.admin_shop_application_router import router as admin_shop_application_router
from app.core.auth_middleware import AuthMiddleware

# Swagger / OpenAPI désactivés en production (surface d'attaque, cartographie des routes).
_IS_PROD = str(settings.ENVIRONMENT).lower() in ("production", "prod")






setup_logging()
logger = get_logger("main")

# -------------------------
# Lifespan (modern FastAPI)
# -------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Tenant Service starting...")
    yield
    logger.info("🛑 Tenant Service stopping...")

# -------------------------
# App init
# -------------------------
app = FastAPI(
    title="Tenant Service",
    version="1.0.0",
    description="Microservice gérant l'la creation des boutiques et la gestion des tenants",
    lifespan=lifespan,
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)

app.get("/v1/health", tags=["health"])(lambda: {"status": "ok"})


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response


# -------------------------
# Middlewares
# -------------------------
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(AuthMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    # Jeton en en-tête Authorization, pas de cookie : pas d'identifiants CORS
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------------
# Static files (uploads)
# -------------------------
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# -------------------------
# Routers
# -------------------------

app.include_router(tenant_router, prefix="/v1")
app.include_router(admin_router, prefix="/v1")
app.include_router(shop_application_router, prefix="/v1")
app.include_router(admin_shop_application_router, prefix="/v1")
# -------------------------
# Root endpoint
# -------------------------
@app.get("/")
def root():
    return {"service": "tenant-service", "status": "running"}

# -------------------------
# Global error handler
# -------------------------
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal Server Error"}
    )

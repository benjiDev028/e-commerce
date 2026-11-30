# app/main.py
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.logging import setup_logging, get_logger
from app.api.endpoints.admin_router import router as admin_router
from app.core.engagement_worker import start_engagement_worker, stop_engagement_worker
from app.api.endpoints.wishlist_router import router as wishlist_router
from app.core.auth_middleware import AuthLoggingMiddleware
from app.core.rate_limit import limiter
from app.core.redis_client import close_redis
from app.api.endpoints.health import router as health_router
from app.api.endpoints.user_router import router as user_router
from app.api.endpoints.auth_router import router as auth_router
from app.api.endpoints.address_router import router as address_router

# Swagger / OpenAPI désactivés en production (surface d'attaque, cartographie des routes).
_IS_PROD = str(settings.ENVIRONMENT).lower() in ("production", "prod")

# -------------------------
# Logging
# -------------------------
setup_logging()
logger = get_logger("main")

# -------------------------
# Lifespan (modern FastAPI)
# -------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Identity Service starting...")
    start_engagement_worker()
    yield
    await stop_engagement_worker()
    await close_redis()
    logger.info("🛑 Identity Service stopping...")

# -------------------------
# App init
# -------------------------
app = FastAPI(
    title="Identity Service",
    version="1.0.0",
    description="Microservice gérant l'authentification et les utilisateurs",
    lifespan=lifespan,
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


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
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(AuthLoggingMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    # Jeton en en-tête Authorization, pas de cookie : pas d'identifiants CORS
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------------
# Routers
# -------------------------
app.include_router(health_router, prefix="/v1")
app.include_router(auth_router, prefix="/v1")
app.include_router(user_router, prefix="/v1")
app.include_router(address_router, prefix="/v1/addresses", tags=["addresses"])
app.include_router(admin_router, prefix="/v1")
app.include_router(wishlist_router, prefix="/v1")
# -------------------------
# Root endpoint
# -------------------------
@app.get("/")
def root():
    return {"service": "identity-service", "status": "running"}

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

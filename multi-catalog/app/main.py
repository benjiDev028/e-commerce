import asyncio
# app/main.py
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware
from contextlib import asynccontextmanager

from app.core import fee_rates
from app.core.logging import setup_logging, get_logger
from app.core.config import settings
from app.core.auth_middleware import AuthMiddleware
from app.core.cache import close_redis
from app.api.admin_category_router import router as admin_category_router
from app.api.admin_product_router import router as admin_product_router
from app.api.category_router import router as category_router
from app.api.internal_router import router as internal_router
from app.api.product_router import router as product_router
from app.api.review_router import router as review_router
from app.api.seo_router import router as seo_router

# Swagger / OpenAPI désactivés en production (surface d'attaque, cartographie des routes).
_IS_PROD = str(settings.ENVIRONMENT).lower() in ("production", "prod")

setup_logging()
logger = get_logger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Catalog Service starting...")
    # Taux des frais client (prix affichés frais inclus), relus chez payment
    fee_task = asyncio.create_task(fee_rates.refresh_loop())
    yield
    fee_task.cancel()
    await close_redis()
    logger.info("🛑 Catalog Service stopping...")


app = FastAPI(
    title="Catalog Service",
    version="1.0.0",
    description="Microservice gérant les produits et catégories du catalogue",
    lifespan=lifespan,
    docs_url=None if _IS_PROD else "/docs",
    redoc_url=None if _IS_PROD else "/redoc",
    openapi_url=None if _IS_PROD else "/openapi.json",
)

app.get("/v1/health", tags=["health"])(lambda: {"status": "ok"})


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/uploads/"):
            # Images cross-origin : CORS only, pas de nosniff (cause OpaqueResponseBlocking)
            response.headers["Access-Control-Allow-Origin"] = "*"
        else:
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["X-XSS-Protection"] = "1; mode=block"
            response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response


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

app.include_router(category_router, prefix="/v1")
app.include_router(admin_category_router, prefix="/v1")
app.include_router(admin_product_router, prefix="/v1")
app.include_router(internal_router, prefix="/v1")
app.include_router(review_router, prefix="/v1")
app.include_router(product_router, prefix="/v1")
app.include_router(seo_router, prefix="/v1")

# Fichiers statiques — uploads locaux (remplacé par CDN/S3 en prod)
_upload_dir = Path(settings.UPLOAD_DIR)
_upload_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(_upload_dir)), name="uploads")


@app.get("/")
def root():
    return {"service": "catalog-service", "status": "running"}


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled error: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal Server Error"}
    )

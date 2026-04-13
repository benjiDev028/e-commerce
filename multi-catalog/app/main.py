# app/main.py
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.core.logging import setup_logging, get_logger
from app.core.auth_middleware import AuthMiddleware
from app.api.admin_category_router import router as admin_category_router

setup_logging()
logger = get_logger("main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("🚀 Catalog Service starting...")
    yield
    logger.info("🛑 Catalog Service stopping...")


app = FastAPI(
    title="Catalog Service",
    version="1.0.0",
    description="Microservice gérant les produits et catégories du catalogue",
    lifespan=lifespan
)

app.get("/v1/health", tags=["health"])(lambda: {"status": "ok"})

app.add_middleware(AuthMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(admin_category_router, prefix="/v1")
# Routers — à ajouter au fur et à mesure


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

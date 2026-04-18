# app/main.py
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from app.core.logging import setup_logging, get_logger
from app.api.endpoints.admin_router import router as admin_router
from app.api.endpoints.admin_user_router import router as admin_user_router
from app.core.auth_middleware import AuthLoggingMiddleware
from app.api.endpoints.health import router as health_router
from app.api.endpoints.user_router import router as user_router
from app.api.endpoints.auth_router import router as auth_router
from app.api.endpoints.address_router import router as address_router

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
    yield
    logger.info("🛑 Identity Service stopping...")

# -------------------------
# App init
# -------------------------
app = FastAPI(
    title="Identity Service",
    version="1.0.0",
    description="Microservice gérant l'authentification et les utilisateurs",
    lifespan=lifespan
)

# -------------------------
# Middlewares
# -------------------------
app.add_middleware(AuthLoggingMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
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
app.include_router(admin_user_router, prefix="/v1")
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

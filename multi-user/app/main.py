from fastapi import FastAPI
from app.api.endpoints.health import router as health_router
from app.api.endpoints.user_router import router as user_router
from app.core.logging import setup_logging, get_logger
from app.api.endpoints.address_router import router as address_router
# --- Setup Logging ---
setup_logging()
logger = get_logger(__name__)

# --- Initialize FastAPI app ---
app = FastAPI(
    title="Identity Service",
    version="1.0.0",
    description="Microservice gérant l'authentification et la gestion des utilisateurs."
)

# --- Include Routers ---
app.include_router(
    health_router,
    prefix="/v1",
    tags=["health"]
)

app.include_router(
    user_router,
    prefix="/v1/users",
    tags=["users"]
)
app.include_router(
    address_router,
    prefix="/v1/addresses",
    tags=["addresses"]
)
# --- Startup Event ---
@app.on_event("startup")
async def startup():
    logger.info("🚀 Identity Service starting...")
    # Ici tu peux ajouter d'autres initialisations, ex: connexion DB, cache, etc.

# --- Shutdown Event ---
@app.on_event("shutdown")
async def shutdown():
    logger.info("🛑 Identity Service stopping...")
    # Ici tu peux fermer des connexions, release des ressources, etc.
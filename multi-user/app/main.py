from fastapi import FastAPI

from app.api.endpoints.health import router as health_router
from app.core.logging import setup_logging, get_logger


setup_logging()

logger = get_logger(__name__)


app = FastAPI(
    title="Identity Service",
    version="1.0.0"
)


app.include_router(
    health_router,
    prefix="/v1",
    tags=["health"]
)


@app.on_event("startup")
async def startup():

    logger.info("User service started")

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
    title="Tenant Service",
    version="1.0.0",
    description="Microservice gérant l'la creation des boutiques et la gestion des tenants",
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

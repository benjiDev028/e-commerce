from fastapi import FastAPI


app = FastAPI(title="multi-order service")


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/health")
async def v1_health() -> dict[str, str]:
    return {"status": "ok"}

from __future__ import annotations

import time
from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.config import APP_VERSION, GIT_COMMIT_SHA, SERVICE_NAME, SHOPFLOW_ENVIRONMENT
from app.consumer import is_rabbitmq_connected
from app.database import pool_is_healthy

router = APIRouter()
_start_time = time.time()


@router.get("/health")
async def health():
    return {"status": "ok", "service": SERVICE_NAME}


@router.get("/ready")
async def ready():
    db_ok = pool_is_healthy()
    rmq_ok = is_rabbitmq_connected()
    if db_ok and rmq_ok:
        return {"status": "ready", "service": SERVICE_NAME}
    return JSONResponse(
        status_code=503,
        content={
            "status": "not_ready",
            "service": SERVICE_NAME,
            "database": "ok" if db_ok else "unavailable",
            "rabbitmq": "ok" if rmq_ok else "unavailable",
        },
    )


@router.get("/api/v1/health/details")
async def health_details():
    db_ok = pool_is_healthy()
    rmq_ok = is_rabbitmq_connected()
    overall = "healthy" if (db_ok and rmq_ok) else "degraded"
    return JSONResponse(
        status_code=200 if overall == "healthy" else 503,
        content={
            "status": overall,
            "service": SERVICE_NAME,
            "version": APP_VERSION,
            "environment": SHOPFLOW_ENVIRONMENT,
            "uptime": round(time.time() - _start_time, 2),
            "dependencies": {
                "database": {"status": "healthy" if db_ok else "unhealthy"},
                "rabbitmq": {"status": "healthy" if rmq_ok else "unhealthy"},
            },
        },
    )


@router.get("/api/v1/version")
async def version():
    return {
        "service": SERVICE_NAME,
        "version": APP_VERSION,
        "gitCommitSha": GIT_COMMIT_SHA,
        "environment": SHOPFLOW_ENVIRONMENT,
    }

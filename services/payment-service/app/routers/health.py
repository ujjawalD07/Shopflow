"""
ShopFlow Payment Service - Health & Version Endpoints
GET /health, GET /ready, GET /api/v1/health/details, GET /api/v1/version
"""

from __future__ import annotations

import time

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.config import SERVICE_NAME, APP_VERSION, GIT_COMMIT_SHA, SHOPFLOW_ENVIRONMENT
from app.database import pool_is_healthy
from app.models import HealthResponse, HealthDetailsResponse, VersionResponse

router = APIRouter()

_start_time: float = time.time()


@router.get("/health", response_model=HealthResponse, tags=["Health"])
async def health():
    """Liveness probe – always returns OK."""
    return HealthResponse(status="ok")


@router.get("/ready", response_model=HealthResponse, tags=["Health"])
async def ready():
    """Readiness probe – checks database connectivity."""
    if pool_is_healthy():
        return HealthResponse(status="ready")
    return JSONResponse(status_code=503, content={"status": "not_ready", "reason": "database_unavailable"})


@router.get(
    "/api/v1/health/details",
    response_model=HealthDetailsResponse,
    tags=["Health"],
)
async def health_details():
    """Detailed health with individual dependency checks."""
    db_ok = pool_is_healthy()
    overall = "healthy" if db_ok else "degraded"
    payload = HealthDetailsResponse(
        status=overall,
        version=APP_VERSION,
        uptime=round(time.time() - _start_time, 2),
        environment=SHOPFLOW_ENVIRONMENT,
        checks={
            "database": {"status": "healthy" if db_ok else "unhealthy"},
        },
    ).model_dump()
    return JSONResponse(status_code=200 if db_ok else 503, content=payload)


@router.get("/api/v1/version", response_model=VersionResponse, tags=["Health"])
async def version():
    return VersionResponse(
        service=SERVICE_NAME,
        version=APP_VERSION,
        gitCommitSha=GIT_COMMIT_SHA,
        environment=SHOPFLOW_ENVIRONMENT,
    )

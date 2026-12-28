"""
ShopFlow Payment Service - FastAPI Application Entry Point

Starts the service on the configured port with structured logging,
database pool initialisation, CORS, and all routers.
"""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import SERVICE_NAME, APP_VERSION, SHOPFLOW_ENVIRONMENT
from app.database import init_pool, close_pool
from app.middleware import (
    setup_logging,
    CorrelationIdMiddleware,
    make_error_response,
)
from app.routers import health, payments

# ---------------------------------------------------------------------------
# Structured logging setup (must happen before anything logs)
# ---------------------------------------------------------------------------
setup_logging()
logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Lifespan: DB pool init / teardown
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    logger.info(
        "Starting %s v%s (%s)",
        SERVICE_NAME,
        APP_VERSION,
        SHOPFLOW_ENVIRONMENT,
    )
    init_pool()
    yield
    close_pool()
    logger.info("Shut down %s", SERVICE_NAME)


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(
    title="ShopFlow Payment Service",
    version=APP_VERSION,
    lifespan=lifespan,
)

# -- Middleware (order matters: outermost first) ----------------------------
app.add_middleware(CorrelationIdMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -- Routers ---------------------------------------------------------------
app.include_router(health.router)
app.include_router(payments.router)


# ---------------------------------------------------------------------------
# Global exception handlers
# ---------------------------------------------------------------------------
@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    correlation_id = getattr(request.state, "correlation_id", None)
    details = []
    for err in exc.errors():
        field = " -> ".join(str(loc) for loc in err.get("loc", []))
        details.append({"field": field, "message": err.get("msg", "")})
    return JSONResponse(
        status_code=422,
        content=make_error_response(
            code="VALIDATION_ERROR",
            message="Request validation failed",
            status_code=422,
            correlation_id=correlation_id,
            details=details,
        ),
    )


@app.exception_handler(Exception)
async def generic_exception_handler(
    request: Request, exc: Exception
) -> JSONResponse:
    correlation_id = getattr(request.state, "correlation_id", None)
    logger.exception(
        "Unhandled exception: %s",
        str(exc),
        extra={"correlationId": correlation_id},
    )
    return JSONResponse(
        status_code=500,
        content=make_error_response(
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected error occurred",
            status_code=500,
            correlation_id=correlation_id,
        ),
    )


# ---------------------------------------------------------------------------
# Direct execution (python -m app.main)
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import uvicorn
    from app.config import PAYMENT_SERVICE_PORT

    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=PAYMENT_SERVICE_PORT,
        reload=True,
    )

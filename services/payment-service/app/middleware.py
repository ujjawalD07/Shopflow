"""
ShopFlow Payment Service - Middleware
Structured JSON logging, correlation-ID propagation, and internal-token verification.
"""

from __future__ import annotations

import json
import logging
import sys
import time
import uuid
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import SERVICE_NAME, APP_VERSION, INTERNAL_SERVICE_TOKEN
from app.models import ErrorEnvelope, ErrorBody


# ---------------------------------------------------------------------------
# Structured JSON Log Formatter
# ---------------------------------------------------------------------------
class JSONFormatter(logging.Formatter):
    """Emit log records as single-line JSON objects to stdout."""

    def format(self, record: logging.LogRecord) -> str:
        log_entry: dict = {
            "timestamp": self.formatTime(record, self.datefmt),
            "level": record.levelname,
            "service": SERVICE_NAME,
            "version": APP_VERSION,
            "correlationId": getattr(record, "correlationId", None),
            "requestId": getattr(record, "requestId", None),
            "message": record.getMessage(),
        }
        duration = getattr(record, "durationMs", None)
        if duration is not None:
            log_entry["durationMs"] = duration
        # Merge any extra keys the caller attached
        for key in ("host", "port", "database", "minconn", "maxconn", "method", "path", "status_code"):
            val = getattr(record, key, None)
            if val is not None:
                log_entry[key] = val
        return json.dumps(log_entry, default=str)


def setup_logging() -> None:
    """Configure the root logger to use structured JSON output on stdout."""
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JSONFormatter())
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(logging.INFO)


# ---------------------------------------------------------------------------
# Correlation-ID / Request-ID Middleware
# ---------------------------------------------------------------------------
class CorrelationIdMiddleware(BaseHTTPMiddleware):
    """Ensure every request carries a correlation ID and a unique request ID."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        correlation_id = request.headers.get("x-correlation-id", str(uuid.uuid4()))
        request_id = str(uuid.uuid4())

        # Stash on request state so handlers can access them
        request.state.correlation_id = correlation_id
        request.state.request_id = request_id

        start = time.perf_counter()
        response: Response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)

        # Attach to response headers
        response.headers["X-Correlation-Id"] = correlation_id
        response.headers["X-Request-Id"] = request_id

        logger = logging.getLogger("http")
        logger.info(
            "%s %s -> %s",
            request.method,
            request.url.path,
            response.status_code,
            extra={
                "correlationId": correlation_id,
                "requestId": request_id,
                "durationMs": duration_ms,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
            },
        )
        return response


# ---------------------------------------------------------------------------
# Internal Token Verification Helpers
# ---------------------------------------------------------------------------
def verify_internal_token(request: Request) -> str | None:
    """Return None if valid, or an error message string if invalid."""
    token = request.headers.get("x-internal-token")
    if not token:
        return "Missing X-Internal-Token header"
    if token != INTERNAL_SERVICE_TOKEN:
        return "Invalid internal service token"
    return None


def make_error_response(
    code: str,
    message: str,
    status_code: int,
    correlation_id: str | None = None,
    details: list | None = None,
) -> dict:
    """Build the standard error envelope as a dict ready for JSONResponse."""
    return ErrorEnvelope(
        error=ErrorBody(
            code=code,
            message=message,
            correlationId=correlation_id,
            details=details,
        )
    ).model_dump()

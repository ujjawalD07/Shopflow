from __future__ import annotations

import json
import logging
import sys
import time
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware

from app.config import APP_VERSION, SERVICE_NAME, SHOPFLOW_ENVIRONMENT
from app.consumer import start_consumer_thread, stop_consumer
from app.database import close_pool, init_pool
from app.routers import health, notifications


class JSONFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        entry = {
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
            entry["durationMs"] = duration
        return json.dumps(entry, default=str)


def setup_logging() -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JSONFormatter())
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(logging.INFO)


setup_logging()
logger = logging.getLogger(__name__)


class CorrelationMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        correlation_id = request.headers.get("x-correlation-id", str(uuid.uuid4()))
        request_id = str(uuid.uuid4())
        request.state.correlation_id = correlation_id
        request.state.request_id = request_id

        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)

        response.headers["X-Correlation-Id"] = correlation_id
        response.headers["X-Request-Id"] = request_id

        logger.info(
            "%s %s -> %s",
            request.method,
            request.url.path,
            response.status_code,
            extra={
                "correlationId": correlation_id,
                "requestId": request_id,
                "durationMs": duration_ms,
            },
        )
        return response


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    logger.info("Starting %s v%s (%s)", SERVICE_NAME, APP_VERSION, SHOPFLOW_ENVIRONMENT)
    for attempt in range(1, 11):
        try:
            init_pool()
            break
        except Exception as exc:
            logger.warning("DB init attempt %d/10 failed: %s", attempt, exc)
            if attempt == 10:
                raise
            time.sleep(3)
    start_consumer_thread()
    yield
    stop_consumer()
    close_pool()
    logger.info("Shut down %s", SERVICE_NAME)


app = FastAPI(title="ShopFlow Notification Service", version=APP_VERSION, lifespan=lifespan)
app.add_middleware(CorrelationMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(health.router)
app.include_router(notifications.router)

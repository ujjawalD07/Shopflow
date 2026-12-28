"""
ShopFlow Payment Service - Configuration
Reads environment variables with sensible defaults for local development.
"""

import os

from dotenv import load_dotenv

load_dotenv()

# ---------------------------------------------------------------------------
# Application
# ---------------------------------------------------------------------------
SERVICE_NAME: str = "payment-service"
APP_VERSION: str = os.environ.get("APP_VERSION", "1.0.0")
GIT_COMMIT_SHA: str = os.environ.get("GIT_COMMIT_SHA", "dev-local")
SHOPFLOW_ENVIRONMENT: str = os.environ.get("SHOPFLOW_ENVIRONMENT", "development")

# ---------------------------------------------------------------------------
# Server
# ---------------------------------------------------------------------------
PAYMENT_SERVICE_PORT: int = int(os.environ.get("PAYMENT_SERVICE_PORT", "3005"))

# ---------------------------------------------------------------------------
# Database
# ---------------------------------------------------------------------------
PAYMENT_DB_URL: str = os.environ.get(
    "PAYMENT_DB_URL",
    "postgresql://payment_user:payment_pass@postgres:5432/payment_db",
)

# Parse DSN into components for psycopg2
_db_url = PAYMENT_DB_URL
# Strip scheme
_db_body = _db_url.split("://", 1)[1] if "://" in _db_url else _db_url
_user_pass, _host_db = _db_body.split("@", 1)
DB_USER, DB_PASSWORD = _user_pass.split(":", 1)
_host_port, DB_NAME = _host_db.split("/", 1)
if ":" in _host_port:
    DB_HOST, _port_str = _host_port.split(":", 1)
    DB_PORT: int = int(_port_str)
else:
    DB_HOST = _host_port
    DB_PORT = 5432

DB_MIN_CONNECTIONS: int = int(os.environ.get("DB_MIN_CONNECTIONS", "2"))
DB_MAX_CONNECTIONS: int = int(os.environ.get("DB_MAX_CONNECTIONS", "10"))

# ---------------------------------------------------------------------------
# Auth / Security
# ---------------------------------------------------------------------------
JWT_SECRET: str = os.environ.get("JWT_SECRET", "shopflow-dev-jwt-secret-change-me")
JWT_EXPIRES_IN: str = os.environ.get("JWT_EXPIRES_IN", "24h")
INTERNAL_SERVICE_TOKEN: str = os.environ.get(
    "INTERNAL_SERVICE_TOKEN", "shopflow-internal-service-token-change-me"
)

# ---------------------------------------------------------------------------
# RabbitMQ
# ---------------------------------------------------------------------------
RABBITMQ_URL: str = os.environ.get("RABBITMQ_URL", "amqp://guest:guest@rabbitmq:5672")
RABBITMQ_EXCHANGE: str = os.environ.get("RABBITMQ_EXCHANGE", "shopflow.events")

# ---------------------------------------------------------------------------
# Payment simulation
# ---------------------------------------------------------------------------
PAYMENT_BASE_FAILURE_RATE: float = float(
    os.environ.get("PAYMENT_BASE_FAILURE_RATE", "0.0")
)

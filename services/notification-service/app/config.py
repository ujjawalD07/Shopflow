import os
from dotenv import load_dotenv

load_dotenv()

SERVICE_NAME: str = "notification-service"
APP_VERSION: str = os.environ.get("APP_VERSION", "1.0.0")
GIT_COMMIT_SHA: str = os.environ.get("GIT_COMMIT_SHA", "dev-local")
SHOPFLOW_ENVIRONMENT: str = os.environ.get("SHOPFLOW_ENVIRONMENT", "development")

NOTIFICATION_SERVICE_PORT: int = int(os.environ.get("NOTIFICATION_SERVICE_PORT", "3006"))

NOTIFICATION_DB_URL: str = os.environ.get(
    "NOTIFICATION_DB_URL",
    "postgresql://notification_user:notification_pass@postgres:5432/notification_db",
)

_db_body = NOTIFICATION_DB_URL.split("://", 1)[1] if "://" in NOTIFICATION_DB_URL else NOTIFICATION_DB_URL
_user_pass, _host_db = _db_body.split("@", 1)
DB_USER, DB_PASSWORD = _user_pass.split(":", 1)
_host_port, DB_NAME = _host_db.split("/", 1)
if ":" in _host_port:
    DB_HOST, _port_str = _host_port.split(":", 1)
    DB_PORT: int = int(_port_str)
else:
    DB_HOST = _host_port
    DB_PORT = 5432

RABBITMQ_URL: str = os.environ.get("RABBITMQ_URL", "amqp://guest:guest@rabbitmq:5672")
RABBITMQ_EXCHANGE: str = os.environ.get("RABBITMQ_EXCHANGE", "shopflow.events")
RABBITMQ_QUEUE: str = os.environ.get("RABBITMQ_QUEUE", "notification.order_events")

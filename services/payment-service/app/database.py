"""
ShopFlow Payment Service - Database Layer
Synchronous psycopg2 connection pool and schema bootstrap.
"""

from __future__ import annotations

import logging
from contextlib import contextmanager
from typing import Generator

import psycopg2
import psycopg2.pool
import psycopg2.extras

from app.config import (
    DB_HOST,
    DB_NAME,
    DB_PASSWORD,
    DB_PORT,
    DB_USER,
    DB_MIN_CONNECTIONS,
    DB_MAX_CONNECTIONS,
)

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Global connection pool
# ---------------------------------------------------------------------------
_pool: psycopg2.pool.ThreadedConnectionPool | None = None

CREATE_TABLES_SQL = """
CREATE TABLE IF NOT EXISTS transactions (
    id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id        UUID            NOT NULL,
    user_id         UUID            NOT NULL,
    amount          NUMERIC(12, 2)  NOT NULL,
    currency        VARCHAR(3)      NOT NULL DEFAULT 'USD',
    status          VARCHAR(20)     NOT NULL,
    failure_reason  VARCHAR(255),
    idempotency_key VARCHAR(128)    UNIQUE NOT NULL,
    created_at      TIMESTAMPTZ     DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_order_id ON transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_idempotency_key ON transactions(idempotency_key);
"""


def init_pool() -> None:
    """Create the global connection pool and bootstrap schema."""
    global _pool
    logger.info(
        "Initialising database connection pool",
        extra={
            "host": DB_HOST,
            "port": DB_PORT,
            "database": DB_NAME,
            "minconn": DB_MIN_CONNECTIONS,
            "maxconn": DB_MAX_CONNECTIONS,
        },
    )
    _pool = psycopg2.pool.ThreadedConnectionPool(
        minconn=DB_MIN_CONNECTIONS,
        maxconn=DB_MAX_CONNECTIONS,
        host=DB_HOST,
        port=DB_PORT,
        dbname=DB_NAME,
        user=DB_USER,
        password=DB_PASSWORD,
    )

    # Auto-create tables
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(CREATE_TABLES_SQL)
        conn.commit()
    logger.info("Database schema initialised successfully")


def close_pool() -> None:
    """Close all connections in the pool."""
    global _pool
    if _pool is not None:
        _pool.closeall()
        _pool = None
        logger.info("Database connection pool closed")


@contextmanager
def get_connection() -> Generator[psycopg2.extensions.connection, None, None]:
    """Yield a connection from the pool, returning it when done."""
    if _pool is None:
        raise RuntimeError("Database pool is not initialised")
    conn = _pool.getconn()
    try:
        yield conn
    finally:
        _pool.putconn(conn)


def pool_is_healthy() -> bool:
    """Quick health probe – try to execute a trivial query."""
    try:
        with get_connection() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
        return True
    except Exception:
        return False

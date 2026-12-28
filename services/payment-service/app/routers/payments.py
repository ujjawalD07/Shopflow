"""
ShopFlow Payment Service - Payment Endpoints

Internal:
  POST /internal/payments/process

External (via gateway):
  GET /api/v1/payments/order/{order_id}
  GET /api/v1/admin/payments
"""

from __future__ import annotations

import logging
import random
import time
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse

from app.config import PAYMENT_BASE_FAILURE_RATE
from app.database import get_connection
from app.middleware import verify_internal_token, make_error_response
from app.models import (
    ProcessPaymentRequest,
    ProcessPaymentResponse,
    TransactionResponse,
    PaginatedTransactionsResponse,
)

router = APIRouter()
logger = logging.getLogger(__name__)

FAILURE_REASONS = [
    "Insufficient funds",
    "Card declined",
    "Payment processor timeout",
    "Risk check failed",
    "Invalid card number",
]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _row_to_transaction(row: tuple, columns: list[str]) -> TransactionResponse:
    """Map a database row to a TransactionResponse."""
    data = dict(zip(columns, row))
    return TransactionResponse(
        transactionId=str(data["id"]),
        orderId=str(data["order_id"]),
        userId=str(data["user_id"]),
        amount=float(data["amount"]),
        currency=data["currency"],
        status=data["status"],
        reason=data.get("failure_reason"),
        createdAt=data["created_at"],
    )


def _get_correlation_id(request: Request) -> str:
    return getattr(request.state, "correlation_id", str(uuid.uuid4()))


# ---------------------------------------------------------------------------
# POST /internal/payments/process
# ---------------------------------------------------------------------------
@router.post("/internal/payments/process", tags=["Internal"])
async def process_payment(body: ProcessPaymentRequest, request: Request):
    correlation_id = _get_correlation_id(request)

    # --- Verify internal token ---
    token_error = verify_internal_token(request)
    if token_error:
        return JSONResponse(
            status_code=403,
            content=make_error_response(
                code="FORBIDDEN",
                message=token_error,
                status_code=403,
                correlation_id=correlation_id,
            ),
        )

    # --- Idempotency key ---
    idempotency_key = request.headers.get("idempotency-key")
    if not idempotency_key:
        return JSONResponse(
            status_code=400,
            content=make_error_response(
                code="BAD_REQUEST",
                message="Missing Idempotency-Key header",
                status_code=400,
                correlation_id=correlation_id,
            ),
        )

    # --- Check existing transaction by idempotency key ---
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, order_id, user_id, amount, currency, status, failure_reason, idempotency_key, created_at "
                "FROM transactions WHERE idempotency_key = %s",
                (idempotency_key,),
            )
            existing = cur.fetchone()
            if existing:
                columns = [desc[0] for desc in cur.description]
                txn = _row_to_transaction(existing, columns)
                resp = ProcessPaymentResponse(
                    transactionId=txn.transactionId,
                    status=txn.status,
                    reason=txn.reason,
                )
                status_code = 200 if txn.status == "SUCCEEDED" else 402
                logger.info(
                    "Idempotent hit for key=%s, returning existing transaction=%s",
                    idempotency_key,
                    txn.transactionId,
                    extra={"correlationId": correlation_id},
                )
                return JSONResponse(status_code=status_code, content=resp.model_dump())

    # --- Insert PENDING transaction ---
    transaction_id = str(uuid.uuid4())
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO transactions (id, order_id, user_id, amount, currency, status, idempotency_key) "
                "VALUES (%s, %s, %s, %s, %s, 'PENDING', %s)",
                (
                    transaction_id,
                    body.orderId,
                    body.userId,
                    body.amount,
                    body.currency,
                    idempotency_key,
                ),
            )
        conn.commit()

    logger.info(
        "Payment transaction created id=%s, order=%s, amount=%s %s",
        transaction_id,
        body.orderId,
        body.amount,
        body.currency,
        extra={"correlationId": correlation_id},
    )

    # --- Simulate processing delay (100-500 ms) ---
    delay = random.uniform(0.1, 0.5)
    time.sleep(delay)

    # --- Determine outcome ---
    should_fail = body.simulateFailure or (random.random() < PAYMENT_BASE_FAILURE_RATE)

    if should_fail:
        failure_reason = random.choice(FAILURE_REASONS)
        final_status = "FAILED"
    else:
        failure_reason = None
        final_status = "SUCCEEDED"

    # --- Update transaction ---
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE transactions SET status = %s, failure_reason = %s WHERE id = %s",
                (final_status, failure_reason, transaction_id),
            )
        conn.commit()

    logger.info(
        "Payment %s for transaction=%s, order=%s",
        final_status,
        transaction_id,
        body.orderId,
        extra={"correlationId": correlation_id},
    )

    resp = ProcessPaymentResponse(
        transactionId=transaction_id,
        status=final_status,
        reason=failure_reason,
    )
    status_code = 200 if final_status == "SUCCEEDED" else 402
    return JSONResponse(status_code=status_code, content=resp.model_dump())


# ---------------------------------------------------------------------------
# GET /api/v1/payments/order/{order_id}
# ---------------------------------------------------------------------------
@router.get(
    "/api/v1/payments/order/{order_id}",
    response_model=list[TransactionResponse],
    tags=["Payments"],
)
async def get_order_payments(order_id: str, request: Request):
    correlation_id = _get_correlation_id(request)

    user_id = request.headers.get("x-user-id")
    if not user_id:
        return JSONResponse(
            status_code=401,
            content=make_error_response(
                code="UNAUTHORIZED",
                message="Missing X-User-Id header",
                status_code=401,
                correlation_id=correlation_id,
            ),
        )

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, order_id, user_id, amount, currency, status, failure_reason, idempotency_key, created_at "
                "FROM transactions WHERE order_id = %s AND user_id = %s ORDER BY created_at DESC",
                (order_id, user_id),
            )
            columns = [desc[0] for desc in cur.description]
            rows = cur.fetchall()

    transactions = [_row_to_transaction(row, columns) for row in rows]
    return [t.model_dump() for t in transactions]


# ---------------------------------------------------------------------------
# GET /api/v1/admin/payments
# ---------------------------------------------------------------------------
@router.get(
    "/api/v1/admin/payments",
    response_model=PaginatedTransactionsResponse,
    tags=["Admin"],
)
async def list_all_payments(
    request: Request,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
):
    correlation_id = _get_correlation_id(request)

    user_role = request.headers.get("x-user-role")
    if user_role != "admin":
        return JSONResponse(
            status_code=403,
            content=make_error_response(
                code="FORBIDDEN",
                message="Admin access required",
                status_code=403,
                correlation_id=correlation_id,
            ),
        )

    offset = (page - 1) * limit

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM transactions")
            total = cur.fetchone()[0]

            cur.execute(
                "SELECT id, order_id, user_id, amount, currency, status, failure_reason, idempotency_key, created_at "
                "FROM transactions ORDER BY created_at DESC LIMIT %s OFFSET %s",
                (limit, offset),
            )
            columns = [desc[0] for desc in cur.description]
            rows = cur.fetchall()

    transactions = [_row_to_transaction(row, columns) for row in rows]

    return PaginatedTransactionsResponse(
        transactions=transactions,
        page=page,
        limit=limit,
        total=total,
    ).model_dump()

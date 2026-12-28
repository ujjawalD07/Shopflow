"""
ShopFlow Payment Service - Pydantic Models
Request/response schemas used across the service.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, List, Optional

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Request Models
# ---------------------------------------------------------------------------
class ProcessPaymentRequest(BaseModel):
    orderId: str = Field(..., description="UUID of the order")
    userId: str = Field(..., description="UUID of the user")
    amount: float = Field(..., gt=0, description="Payment amount")
    currency: str = Field(default="USD", min_length=3, max_length=3)
    simulateFailure: bool = Field(default=False)


# ---------------------------------------------------------------------------
# Response Models
# ---------------------------------------------------------------------------
class TransactionResponse(BaseModel):
    transactionId: str
    orderId: str
    userId: str
    amount: float
    currency: str
    status: str
    reason: Optional[str] = None
    createdAt: datetime


class ProcessPaymentResponse(BaseModel):
    transactionId: str
    status: str
    reason: Optional[str] = None


class PaginatedTransactionsResponse(BaseModel):
    transactions: List[TransactionResponse]
    page: int
    limit: int
    total: int


# ---------------------------------------------------------------------------
# Error Models
# ---------------------------------------------------------------------------
class ErrorDetail(BaseModel):
    field: Optional[str] = None
    message: str


class ErrorBody(BaseModel):
    code: str
    message: str
    correlationId: Optional[str] = None
    details: Optional[List[ErrorDetail]] = None


class ErrorEnvelope(BaseModel):
    error: ErrorBody


# ---------------------------------------------------------------------------
# Health / Version
# ---------------------------------------------------------------------------
class HealthResponse(BaseModel):
    status: str


class HealthDetailsResponse(BaseModel):
    status: str
    version: str
    uptime: float
    environment: str
    checks: dict[str, Any]


class VersionResponse(BaseModel):
    service: str
    version: str
    gitCommitSha: str
    environment: str

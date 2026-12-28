from __future__ import annotations

import uuid
from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse

from app.database import get_connection
from app.models import NotificationItem, NotificationListResponse

router = APIRouter()


@router.get("/api/v1/notifications", response_model=NotificationListResponse)
async def list_notifications(
    request: Request,
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
):
    correlation_id = getattr(request.state, "correlation_id", str(uuid.uuid4()))
    user_id = request.headers.get("x-user-id")
    if not user_id:
        return JSONResponse(
            status_code=401,
            content={
                "error": {
                    "code": "UNAUTHORIZED",
                    "message": "Missing X-User-Id header",
                    "correlationId": correlation_id,
                }
            },
        )

    offset = (page - 1) * limit
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM notifications WHERE user_id = %s", (user_id,))
            total = cur.fetchone()[0]

            cur.execute(
                """
                SELECT id, event_id, order_id, user_id, event_type, channel, status, message, created_at
                FROM notifications
                WHERE user_id = %s
                ORDER BY created_at DESC
                LIMIT %s OFFSET %s
                """,
                (user_id, limit, offset),
            )
            rows = cur.fetchall()

    items = [
        NotificationItem(
            id=str(r[0]),
            eventId=str(r[1]),
            orderId=str(r[2]),
            userId=str(r[3]),
            eventType=r[4],
            channel=r[5],
            status=r[6],
            message=r[7],
            createdAt=r[8],
        )
        for r in rows
    ]

    return NotificationListResponse(
        notifications=items,
        page=page,
        limit=limit,
        total=total,
    )

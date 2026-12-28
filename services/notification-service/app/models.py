from __future__ import annotations

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel


class NotificationItem(BaseModel):
    id: str
    eventId: str
    orderId: str
    userId: str
    eventType: str
    channel: str
    status: str
    message: str
    createdAt: datetime


class NotificationListResponse(BaseModel):
    notifications: List[NotificationItem]
    page: int
    limit: int
    total: int

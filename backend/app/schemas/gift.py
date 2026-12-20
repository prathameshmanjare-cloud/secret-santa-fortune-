from datetime import datetime

from pydantic import BaseModel, Field

from app.models import GiftStatus


class GiftUpdate(BaseModel):
    status: GiftStatus
    notes: str | None = Field(default=None, max_length=1000)


class GiftHistoryItem(BaseModel):
    status: GiftStatus
    notes: str | None
    created_at: datetime


class GiftOut(BaseModel):
    status: GiftStatus
    notes: str | None
    progress_percent: int
    gift_photo: str | None = None
    gift_photo_at: datetime | None = None
    gift_photo_deadline: datetime | None = None
    deadline_passed: bool = False
    updated_at: datetime | None
    history: list[GiftHistoryItem]

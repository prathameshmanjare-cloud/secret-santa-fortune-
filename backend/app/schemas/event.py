from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models import EventStatus
from app.schemas.common import ORM


class PublicEvent(BaseModel):
    club_name: str
    tagline: str
    event_name: str
    description: str | None
    event_date: datetime | None
    venue: str | None
    gift_budget: Decimal
    currency: str
    registration_open: bool
    registration_close: datetime | None
    participant_count: int
    event_status: EventStatus


class EventSettingsIn(BaseModel):
    event_name: str | None = Field(default=None, min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=4000)
    event_date: datetime | None = None
    venue: str | None = Field(default=None, max_length=255)
    gift_budget: Decimal | None = Field(default=None, gt=0, le=1_000_000)
    registration_open: bool | None = None
    registration_close: datetime | None = None
    invitation_code: str | None = Field(default=None, min_length=4, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    gift_photo_deadline: datetime | None = None
    clear_gift_photo_deadline: bool = False
    clear_event_date: bool = False
    clear_registration_close: bool = False


class EventAdminOut(ORM):
    id: int
    event_name: str
    description: str | None
    event_date: datetime | None
    venue: str | None
    gift_budget: Decimal
    currency: str
    registration_open: bool
    registration_close: datetime | None
    invitation_code: str
    allocation_locked: bool
    reveal_enabled: bool
    gift_photo_deadline: datetime | None = None
    event_status: EventStatus


class AnnouncementIn(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    content: str = Field(min_length=2, max_length=5000)
    notify: bool = True


class AnnouncementUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    content: str | None = Field(default=None, min_length=2, max_length=5000)


class AnnouncementOut(ORM):
    id: int
    title: str
    content: str
    created_at: datetime
    updated_at: datetime

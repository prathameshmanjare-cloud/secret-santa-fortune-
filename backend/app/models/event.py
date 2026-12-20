import enum
from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, Enum, ForeignKey, Numeric, String, Text, UniqueConstraint, false, func, true
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime
from app.models.user import RegistrationStatus


class EventStatus(str, enum.Enum):
    REGISTRATION = "REGISTRATION"
    DRAWN = "DRAWN"
    LOCKED = "LOCKED"
    REVEALED = "REVEALED"


class Event(Base):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_name: Mapped[str] = mapped_column(String(160), default="Secret Santa 2026")
    description: Mapped[str | None] = mapped_column(Text)
    event_date: Mapped[datetime | None] = mapped_column(UTCDateTime())  # NULL = TBD
    venue: Mapped[str | None] = mapped_column(String(255))
    gift_budget: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=500, server_default="500")
    currency: Mapped[str] = mapped_column(String(3), default="INR", server_default="INR")
    registration_open: Mapped[bool] = mapped_column(default=True, server_default=true())
    registration_close: Mapped[datetime | None] = mapped_column(UTCDateTime())
    invitation_code: Mapped[str] = mapped_column(String(40))
    allocation_locked: Mapped[bool] = mapped_column(default=False, server_default=false())
    reveal_enabled: Mapped[bool] = mapped_column(default=False, server_default=false())
    event_status: Mapped[EventStatus] = mapped_column(
        Enum(EventStatus, native_enum=False, length=20), default=EventStatus.REGISTRATION, server_default="REGISTRATION"
    )
    gift_photo_deadline: Mapped[datetime | None] = mapped_column(UTCDateTime())
    current_batch_id: Mapped[str | None] = mapped_column(String(36))
    locked_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    revealed_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now(), onupdate=func.now())


class EventParticipant(Base):
    __tablename__ = "event_participants"
    __table_args__ = (UniqueConstraint("event_id", "user_id", name="uq_event_participants_event_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    approval_status: Mapped[RegistrationStatus] = mapped_column(
        Enum(RegistrationStatus, native_enum=False, length=20), default=RegistrationStatus.PENDING, server_default="PENDING"
    )
    is_eligible: Mapped[bool] = mapped_column(default=True, server_default=true())
    joined_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())


class Announcement(Base):
    __tablename__ = "announcements"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    content: Mapped[str] = mapped_column(Text)
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now(), onupdate=func.now())

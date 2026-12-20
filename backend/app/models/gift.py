import enum
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime


class GiftStatus(str, enum.Enum):
    PLANNING = "PLANNING"
    PURCHASED = "PURCHASED"
    WRAPPED = "WRAPPED"
    DELIVERED = "DELIVERED"


GIFT_ORDER = [GiftStatus.PLANNING, GiftStatus.PURCHASED, GiftStatus.WRAPPED, GiftStatus.DELIVERED]


class GiftTracking(Base):
    """Progress of the gift a user (the giver) is preparing."""

    __tablename__ = "gift_tracking"
    __table_args__ = (UniqueConstraint("event_id", "user_id", name="uq_gift_tracking_event_user"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    status: Mapped[GiftStatus] = mapped_column(
        Enum(GiftStatus, native_enum=False, length=20), default=GiftStatus.PLANNING, server_default="PLANNING"
    )
    notes: Mapped[str | None] = mapped_column(Text)
    gift_photo: Mapped[str | None] = mapped_column(String(500))
    gift_photo_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now(), onupdate=func.now())


class GiftStatusHistory(Base):
    __tablename__ = "gift_status_history"

    id: Mapped[int] = mapped_column(primary_key=True)
    gift_tracking_id: Mapped[int] = mapped_column(ForeignKey("gift_tracking.id", ondelete="CASCADE"), index=True)
    status: Mapped[GiftStatus] = mapped_column(Enum(GiftStatus, native_enum=False, length=20))
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())

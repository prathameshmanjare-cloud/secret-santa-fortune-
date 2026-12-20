from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, func, text, true
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base, UTCDateTime


class Assignment(Base):
    """One giver -> recipient pair. Old batches are kept (is_active = false) as history.

    Uniqueness is enforced by the database for the ACTIVE rows only: every giver and
    every recipient appears at most once per event.
    """

    __tablename__ = "secret_santa_assignments"
    __table_args__ = (
        CheckConstraint("giver_user_id <> recipient_user_id", name="no_self_assignment"),
        Index(
            "uq_assignments_active_giver", "event_id", "giver_user_id", unique=True,
            postgresql_where=text("is_active"), sqlite_where=text("is_active"),
        ),
        Index(
            "uq_assignments_active_recipient", "event_id", "recipient_user_id", unique=True,
            postgresql_where=text("is_active"), sqlite_where=text("is_active"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    giver_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    recipient_user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    allocation_batch_id: Mapped[str] = mapped_column(String(36), index=True)
    is_active: Mapped[bool] = mapped_column(default=True, server_default=true())
    opened_at: Mapped[datetime | None] = mapped_column(UTCDateTime())  # reveal animation seen
    superseded_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    superseded_reason: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), server_default=func.now())

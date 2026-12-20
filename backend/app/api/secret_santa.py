from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, require_member
from app.core.errors import AppError
from app.core.security import utcnow
from app.models import Assignment, Event, User

router = APIRouter(prefix="/secret-santa", tags=["Secret Santa"])


def _mine(db: Session, event: Event, user: User) -> Assignment | None:
    return db.scalar(select(Assignment).where(
        Assignment.event_id == event.id, Assignment.giver_user_id == user.id, Assignment.is_active.is_(True)))


@router.get("/status")
def status(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Event-level state only. Says nothing about who is paired with whom."""
    return {
        "allocation_locked": event.allocation_locked, "reveal_enabled": event.reveal_enabled,
        "event_status": event.event_status, "has_assignment": _mine(db, event, user) is not None,
    }


@router.get("/my-assignment")
def my_assignment(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    a = _mine(db, event, user)
    base = {"reveal_enabled": event.reveal_enabled, "has_assignment": a is not None}
    if not event.reveal_enabled or a is None:
        return {**base, "revealed": False, "recipient": None, "opened": False, "conversation_id": None}
    rec = db.get(User, a.recipient_user_id)
    from app.models import Conversation
    conv = db.scalar(select(Conversation).where(Conversation.assignment_id == a.id))
    return {**base, "revealed": True, "opened": a.opened_at is not None, "conversation_id": conv.id if conv else None,
            "recipient": {"full_name": rec.full_name, "profile_image": rec.profile_image}}


@router.get("/my-recipient")
def my_recipient(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    if not event.reveal_enabled:
        raise AppError(403, "reveal_not_enabled", "The mystery has not been revealed yet.")
    a = _mine(db, event, user)
    if a is None:
        raise AppError(404, "no_assignment", "You have no assignment.")
    rec = db.get(User, a.recipient_user_id)
    return {"full_name": rec.full_name, "profile_image": rec.profile_image}


@router.post("/open", status_code=204)
def mark_opened(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Called after the gift-opening animation so it plays once."""
    a = _mine(db, event, user)
    if a is None or not event.reveal_enabled:
        raise AppError(403, "reveal_not_enabled", "The mystery has not been revealed yet.")
    if a.opened_at is None:
        a.opened_at = utcnow()
        db.commit()

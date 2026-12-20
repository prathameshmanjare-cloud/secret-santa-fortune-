import secrets

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import as_utc, utcnow
from app.models import Event, EventParticipant, EventStatus, RegistrationStatus, User


def get_event(db: Session) -> Event:
    event = db.scalar(select(Event).order_by(Event.id).limit(1))
    if event is None:
        event = Event(
            event_name=settings.app_name,
            description="A club-wide Secret Santa gift exchange for the Rotaract Club of Pune City Fortune.",
            invitation_code=secrets.token_urlsafe(6).upper().replace("-", "X").replace("_", "Y"),
            event_status=EventStatus.REGISTRATION,
        )
        db.add(event)
        db.commit()
    return event


def registration_is_open(event: Event) -> bool:
    if not event.registration_open:
        return False
    close = as_utc(event.registration_close)
    return close is None or close > utcnow()


def ensure_participant(db: Session, event: Event, user: User, status: RegistrationStatus) -> EventParticipant:
    part = db.scalar(select(EventParticipant).where(EventParticipant.event_id == event.id, EventParticipant.user_id == user.id))
    if part is None:
        part = EventParticipant(event_id=event.id, user_id=user.id, approval_status=status, is_eligible=True)
        db.add(part)
    else:
        part.approval_status = status
    return part

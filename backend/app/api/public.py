from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.models import EventParticipant, RegistrationStatus
from app.schemas.event import PublicEvent
from app.services.event_service import get_event, registration_is_open

router = APIRouter(prefix="/public", tags=["Public"])

MODERATION_POLICY = (
    "Messages are anonymous between you and your Secret Santa. Administrators cannot read conversations. "
    "They can only review a message that someone reports, and may reveal who sent a reported message "
    "only to investigate a policy violation. Every such action is recorded in the audit log."
)


@router.get("/event", response_model=PublicEvent)
def public_event(db: Session = Depends(get_db)):
    event = get_event(db)
    count = db.scalar(select(func.count()).select_from(EventParticipant).where(
        EventParticipant.event_id == event.id, EventParticipant.approval_status == RegistrationStatus.APPROVED))
    return PublicEvent(
        club_name=settings.club_name, tagline=settings.tagline, event_name=event.event_name,
        description=event.description, event_date=event.event_date, venue=event.venue,
        gift_budget=event.gift_budget, currency=event.currency, registration_open=registration_is_open(event),
        registration_close=event.registration_close, participant_count=count or 0, event_status=event.event_status,
    )


@router.get("/moderation-policy")
def moderation_policy():
    return {"policy": MODERATION_POLICY}

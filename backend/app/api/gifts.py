from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, require_member
from app.core.errors import AppError
from app.core.ratelimit import rate_limit
from app.core.security import as_utc, utcnow
from app.services import storage
from app.models import GIFT_ORDER, Assignment, Event, GiftStatus, GiftStatusHistory, GiftTracking, User
from app.schemas.gift import GiftHistoryItem, GiftOut, GiftUpdate

router = APIRouter(prefix="/gifts", tags=["Gift tracker"])


def _deadline_passed(event: Event) -> bool:
    return event.gift_photo_deadline is not None and utcnow() > as_utc(event.gift_photo_deadline)


def _out(db: Session, g: GiftTracking | None, event: Event | None = None) -> GiftOut:
    extra = {"gift_photo_deadline": event.gift_photo_deadline if event else None,
             "deadline_passed": _deadline_passed(event) if event else False}
    if g is None:
        return GiftOut(status=GiftStatus.PLANNING, notes=None, progress_percent=0, updated_at=None, history=[], **extra)
    hist = db.scalars(select(GiftStatusHistory).where(GiftStatusHistory.gift_tracking_id == g.id).order_by(GiftStatusHistory.id.desc()))
    return GiftOut(
        gift_photo=g.gift_photo, gift_photo_at=g.gift_photo_at, **extra,
        status=g.status, notes=g.notes, progress_percent=round(GIFT_ORDER.index(g.status) / (len(GIFT_ORDER) - 1) * 100),
        updated_at=g.updated_at, history=[GiftHistoryItem(status=h.status, notes=h.notes, created_at=h.created_at) for h in hist],
    )


@router.get("/me", response_model=GiftOut)
def my_gift(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    g = db.scalar(select(GiftTracking).where(GiftTracking.event_id == event.id, GiftTracking.user_id == user.id))
    return _out(db, g, event)


@router.put("/me", response_model=GiftOut)
def update_gift(body: GiftUpdate, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """The tracker is always keyed to the caller; there is no way to address someone else's."""
    has_assignment = db.scalar(select(Assignment.id).where(
        Assignment.event_id == event.id, Assignment.giver_user_id == user.id, Assignment.is_active.is_(True)))
    if not event.reveal_enabled or has_assignment is None:
        raise AppError(403, "reveal_not_enabled", "The gift tracker opens after the Secret Santa reveal.")
    g = db.scalar(select(GiftTracking).where(GiftTracking.event_id == event.id, GiftTracking.user_id == user.id))
    if g is None:
        g = GiftTracking(event_id=event.id, user_id=user.id, status=body.status, notes=body.notes)
        db.add(g)
        db.flush()
    else:
        g.status, g.notes = body.status, body.notes
    db.add(GiftStatusHistory(gift_tracking_id=g.id, status=body.status, notes=body.notes))
    db.commit()
    db.refresh(g)
    return _out(db, g, event)


@router.post("/me/photo", response_model=GiftOut, dependencies=[rate_limit("gift-photo", 10, 600)])
async def upload_gift_photo(file: UploadFile = File(...), user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """The giver's photo of the gift they bought. Revealed (without the giver's name) on Santa reveal day."""
    from starlette.concurrency import run_in_threadpool

    has_assignment = db.scalar(select(Assignment.id).where(
        Assignment.event_id == event.id, Assignment.giver_user_id == user.id, Assignment.is_active.is_(True)))
    if not event.reveal_enabled or has_assignment is None:
        raise AppError(403, "reveal_not_enabled", "You can upload your gift photo once you know who you are gifting.")
    if _deadline_passed(event):
        raise AppError(403, "deadline_passed", "The gift photo deadline has passed. Please contact the club admin.")
    data = await file.read(storage.settings.max_upload_bytes + 1)
    url = await run_in_threadpool(storage.store_image, data, "gifts")
    g = db.scalar(select(GiftTracking).where(GiftTracking.event_id == event.id, GiftTracking.user_id == user.id))
    if g is None:
        g = GiftTracking(event_id=event.id, user_id=user.id, status=GiftStatus.PURCHASED)
        db.add(g)
    g.gift_photo, g.gift_photo_at = url, utcnow()
    db.commit()
    db.refresh(g)
    return _out(db, g, event)

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, get_current_user, require_member
from app.core.ratelimit import rate_limit
from app.models import (
    Announcement, Assignment, Conversation, Event, GiftTracking, Message, Notification, User, Wishlist,
)
from app.schemas.user import ProfileUpdate, UserOut
from app.services import storage
from app.services.wishlist_service import completion_percent

router = APIRouter(prefix="/members", tags=["Member"])


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.put("/me", response_model=UserOut)
def update_me(body: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = body.model_dump(exclude_unset=True)
    for field, value in data.items():
        if field == "full_name" and value is None:
            continue
        setattr(user, field, value)
    db.commit()
    return user


@router.post("/me/avatar", response_model=UserOut, dependencies=[rate_limit("avatar-ip", 10, 600)])
async def upload_avatar(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    data = await file.read(storage.settings.max_upload_bytes + 1)
    from starlette.concurrency import run_in_threadpool

    url = await run_in_threadpool(storage.store_avatar, data, user.id)
    user.profile_image = url
    db.commit()
    return user


@router.post("/me/childhood-photo", response_model=UserOut, dependencies=[rate_limit("avatar-ip", 10, 600)])
async def upload_childhood_photo(file: UploadFile = File(...), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The photo shown to the person you gift, instead of your name, on the Santa reveal day."""
    from starlette.concurrency import run_in_threadpool

    data = await file.read(storage.settings.max_upload_bytes + 1)
    user.childhood_photo = await run_in_threadpool(storage.store_image, data, "childhood")
    db.commit()
    return user


@router.get("/me/dashboard")
def dashboard(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Everything the member home needs. The recipient appears ONLY after the server-side reveal."""
    from app.services.chat_service import unread_count

    assignment = db.scalar(select(Assignment).where(
        Assignment.event_id == event.id, Assignment.giver_user_id == user.id, Assignment.is_active.is_(True)))
    my_santa = {"state": "not_drawn", "recipient": None, "opened": False}
    if assignment is not None:
        my_santa["state"] = "locked"
        if event.reveal_enabled:
            rec = db.get(User, assignment.recipient_user_id)
            my_santa = {"state": "revealed", "opened": assignment.opened_at is not None,
                        "recipient": {"full_name": rec.full_name, "profile_image": rec.profile_image}}
    elif event.reveal_enabled:
        my_santa["state"] = "unassigned"
    elif event.allocation_locked:
        my_santa["state"] = "unassigned"

    wl = db.scalar(select(Wishlist).where(Wishlist.event_id == event.id, Wishlist.user_id == user.id))
    gift = db.scalar(select(GiftTracking).where(GiftTracking.event_id == event.id, GiftTracking.user_id == user.id))
    unread_msgs = 0
    if event.reveal_enabled:
        conv_ids = db.scalars(
            select(Conversation.id).join(Assignment, Assignment.id == Conversation.assignment_id).where(
                Assignment.is_active.is_(True), (Assignment.giver_user_id == user.id) | (Assignment.recipient_user_id == user.id)))
        unread_msgs = sum(unread_count(db, cid, user.id) for cid in conv_ids)
    announcements = db.scalars(select(Announcement).where(Announcement.event_id == event.id).order_by(Announcement.id.desc()).limit(3))
    unread_notifs = db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False)))
    return {
        "user": UserOut.model_validate(user),
        "event": {
            "event_name": event.event_name, "event_date": event.event_date, "venue": event.venue,
            "gift_budget": event.gift_budget, "currency": event.currency, "allocation_locked": event.allocation_locked,
            "reveal_enabled": event.reveal_enabled, "event_status": event.event_status,
        },
        "my_secret_santa": my_santa,
        "wishlist_completion": completion_percent(wl),
        "gift_status": gift.status if gift else "PLANNING",
        "unread_messages": unread_msgs,
        "unread_notifications": unread_notifs or 0,
        "announcements": [{"id": a.id, "title": a.title, "content": a.content, "created_at": a.created_at} for a in announcements],
    }

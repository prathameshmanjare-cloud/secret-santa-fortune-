from datetime import datetime

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.core.errors import AppError
from app.models import Announcement, Event, Notification, User
from app.core.deps import current_event, require_member
from app.schemas.common import Message, ORM
from app.schemas.event import AnnouncementOut

router = APIRouter(tags=["Notifications"])


class NotificationOut(ORM):
    id: int
    title: str
    message: str
    type: str
    link: str | None
    is_read: bool
    created_at: datetime


class NotificationPage(BaseModel):
    items: list[NotificationOut]
    total: int
    unread_count: int
    page: int
    page_size: int


@router.get("/notifications", response_model=NotificationPage)
def list_notifications(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), unread_only: bool = False,
                       user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = select(Notification).where(Notification.user_id == user.id)
    if unread_only:
        q = q.where(Notification.is_read.is_(False))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(q.order_by(Notification.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    unread = db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False)))
    return NotificationPage(items=rows, total=total, unread_count=unread, page=page, page_size=page_size)


@router.put("/notifications/read-all", response_model=Message)
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False)).values(is_read=True))
    db.commit()
    return Message(message="All notifications marked as read.")


@router.put("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id))
    if n is None:
        raise AppError(404, "notification_not_found", "Notification not found.")
    n.is_read = True
    db.commit()
    return n


@router.get("/announcements", response_model=list[AnnouncementOut])
def announcements(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    return db.scalars(select(Announcement).where(Announcement.event_id == event.id).order_by(Announcement.id.desc()).limit(50)).all()

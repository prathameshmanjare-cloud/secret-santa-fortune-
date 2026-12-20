"""In-app notifications, with a channel registry so email/SMS can be added later.

To add a channel, implement `NotificationChannel.deliver` and append an instance to
`EXTRA_CHANNELS`. In-app rows are always written; extra channels run after commit-safe
queueing in your own implementation.
"""
from typing import Protocol

from sqlalchemy.orm import Session

from app.models import Notification


class NotificationChannel(Protocol):
    name: str

    def deliver(self, user_id: int, title: str, message: str, link: str | None) -> None: ...


EXTRA_CHANNELS: list[NotificationChannel] = []  # e.g. EmailChannel(), SmsChannel()


def notify(db: Session, user_id: int, title: str, message: str, type_: str = "general", link: str | None = None) -> None:
    db.add(Notification(user_id=user_id, title=title, message=message, type=type_, link=link))
    for ch in EXTRA_CHANNELS:
        ch.deliver(user_id, title, message, link)


def notify_many(db: Session, user_ids: list[int], title: str, message: str, type_: str = "general", link: str | None = None) -> None:
    for uid in user_ids:
        notify(db, uid, title, message, type_, link)

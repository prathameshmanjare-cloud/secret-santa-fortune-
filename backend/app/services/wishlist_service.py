from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Event, Wishlist

MAX_ITEMS = 5
MIN_ITEMS = 3


def get_or_create(db: Session, event: Event, user_id: int) -> Wishlist:
    wl = db.scalar(select(Wishlist).where(Wishlist.event_id == event.id, Wishlist.user_id == user_id))
    if wl is None:
        wl = Wishlist(event_id=event.id, user_id=user_id, favourite_colours=[], hobbies=[], favourite_snacks=[],
                      favourite_brands=[], interests=[])
        db.add(wl)
        db.flush()
    return wl


def completion_percent(wl: Wishlist | None) -> int:
    """Items: 40% (3 needed), 6 profile sections: 10/10/10/10/10/10."""
    if wl is None:
        return 0
    pts = 40 * min(len(wl.items), MIN_ITEMS) / MIN_ITEMS
    for field in ("favourite_colours", "hobbies", "favourite_snacks", "favourite_brands", "interests"):
        if getattr(wl, field):
            pts += 10 if field in ("favourite_colours", "hobbies", "favourite_snacks") else 5
    if wl.preferences and wl.preferences.strip():
        pts += 10
    if wl.dislikes and wl.dislikes.strip():
        pts += 10
    return int(round(min(pts, 100)))

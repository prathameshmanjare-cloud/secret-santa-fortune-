from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, require_member
from app.core.errors import AppError
from app.models import Assignment, Event, User, Wishlist, WishlistItem
from app.schemas.wishlist import WishlistItemIn, WishlistItemOut, WishlistOut, WishlistProfileIn
from app.services.wishlist_service import MAX_ITEMS, completion_percent, get_or_create

router = APIRouter(tags=["Wishlist"])


def _out(wl: Wishlist) -> WishlistOut:
    out = WishlistOut.model_validate(wl)
    out.completion_percent = completion_percent(wl)
    return out


@router.get("/wishlist/me", response_model=WishlistOut)
def my_wishlist(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    wl = get_or_create(db, event, user.id)
    db.commit()
    return _out(wl)


@router.put("/wishlist/me", response_model=WishlistOut)
def update_wishlist(body: WishlistProfileIn, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    wl = get_or_create(db, event, user.id)
    for field, value in body.model_dump().items():
        setattr(wl, field, value)
    db.commit()
    return _out(wl)


@router.post("/wishlist/items", response_model=WishlistItemOut, status_code=201)
def add_item(body: WishlistItemIn, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    wl = get_or_create(db, event, user.id)
    if len(wl.items) >= MAX_ITEMS:
        raise AppError(409, "wishlist_full", f"You can add up to {MAX_ITEMS} gift ideas.")
    item = WishlistItem(wishlist_id=wl.id, title=body.title.strip(), description=body.description,
                        product_url=str(body.product_url) if body.product_url else None, priority=body.priority)
    db.add(item)
    db.commit()
    return item


def _own_item(db: Session, event: Event, user: User, item_id: int) -> WishlistItem:
    # Ownership is part of the query: another member's item id simply 404s.
    item = db.scalar(select(WishlistItem).join(Wishlist).where(
        WishlistItem.id == item_id, Wishlist.user_id == user.id, Wishlist.event_id == event.id))
    if item is None:
        raise AppError(404, "item_not_found", "Wishlist item not found.")
    return item


@router.put("/wishlist/items/{item_id}", response_model=WishlistItemOut)
def edit_item(item_id: int, body: WishlistItemIn, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    item = _own_item(db, event, user, item_id)
    item.title, item.description, item.priority = body.title.strip(), body.description, body.priority
    item.product_url = str(body.product_url) if body.product_url else None
    db.commit()
    return item


@router.delete("/wishlist/items/{item_id}", status_code=204)
def delete_item(item_id: int, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    db.delete(_own_item(db, event, user, item_id))
    db.commit()


@router.get("/recipients/wishlist")
def recipient_wishlist(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Read-only, and only for the caller's own recipient, only after the reveal."""
    if not event.reveal_enabled:
        raise AppError(403, "reveal_not_enabled", "Your recipient's wishlist unlocks when the reveal is enabled.")
    a = db.scalar(select(Assignment).where(Assignment.event_id == event.id, Assignment.giver_user_id == user.id, Assignment.is_active.is_(True)))
    if a is None:
        raise AppError(404, "no_assignment", "You have no assignment.")
    rec = db.get(User, a.recipient_user_id)
    wl = db.scalar(select(Wishlist).where(Wishlist.event_id == event.id, Wishlist.user_id == rec.id))
    data = _out(wl) if wl else None
    return {"recipient_name": rec.full_name, "wishlist": data}

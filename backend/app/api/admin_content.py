from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, require_admin
from app.core.errors import AppError
from app.core.security import utcnow
from app.models import (
    Announcement, AuditLog, Assignment, Conversation, Event, GIFT_ORDER, GiftStatus, GiftTracking, Message,
    MessageReport, RegistrationStatus, ReportStatus, User, Wishlist,
)
from app.schemas.admin import DiscloseIn, ReportAction
from app.schemas.common import Message as Msg
from app.schemas.event import AnnouncementIn, AnnouncementOut, AnnouncementUpdate, EventAdminOut, EventSettingsIn
from app.services import draw_service
from app.services.audit import audit
from app.services.notifications import notify_many
from app.services.wishlist_service import completion_percent

router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(require_admin)])


# ------------------------------------------------------------ dashboard
def _wishlist_stats(db: Session, event: Event) -> dict:
    eligible = draw_service.eligible_user_ids(db, event)
    wls = {w.user_id: w for w in db.scalars(select(Wishlist).where(Wishlist.event_id == event.id))}
    pcts = [completion_percent(wls.get(uid)) for uid in eligible]
    n = len(pcts)
    return {
        "participants": n,
        "average_completion": round(sum(pcts) / n) if n else 0,
        "complete": sum(1 for p in pcts if p >= 100),
        "in_progress": sum(1 for p in pcts if 0 < p < 100),
        "not_started": sum(1 for p in pcts if p == 0),
    }


def _gift_progress(db: Session, event: Event) -> dict:
    givers = [a.giver_user_id for a in draw_service.active_assignments(db, event)]
    counts = {s.value: 0 for s in GIFT_ORDER}
    tracked = {g.user_id: g.status for g in db.scalars(select(GiftTracking).where(GiftTracking.event_id == event.id))}
    for uid in givers:
        counts[tracked.get(uid, GiftStatus.PLANNING).value] += 1
    total = len(givers)
    avg = round(sum(GIFT_ORDER.index(GiftStatus(k)) * v for k, v in counts.items()) / (max(total, 1) * 3) * 100)
    return {"total_givers": total, "counts": counts, "purchased_or_later": total - counts["PLANNING"],
            "delivered": counts["DELIVERED"], "overall_percent": avg}


@router.get("/dashboard")
def dashboard(event: Event = Depends(current_event), db: Session = Depends(get_db)):
    def cnt(*where):
        return db.scalar(select(func.count()).select_from(User).where(*where)) or 0
    gifts = _gift_progress(db, event)
    return {
        "total_members": cnt(), "approved_members": cnt(User.registration_status == RegistrationStatus.APPROVED),
        "pending_registrations": cnt(User.registration_status == RegistrationStatus.PENDING),
        "eligible_participants": len(draw_service.eligible_user_ids(db, event)),
        "draw": {"event_status": event.event_status, "has_allocation": bool(draw_service.active_assignments(db, event)),
                 "locked": event.allocation_locked, "reveal_enabled": event.reveal_enabled},
        "wishlists": _wishlist_stats(db, event),
        "gifts_purchased": gifts["purchased_or_later"], "gifts_delivered": gifts["delivered"], "gift_progress": gifts,
        "open_reports": db.scalar(select(func.count()).select_from(MessageReport).where(MessageReport.status == ReportStatus.OPEN)) or 0,
    }


@router.get("/tracker")
def tracker(admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Admin-only full view: per-member completion, who gifts whom, and gift status.

    Deliberately includes pairings (explicit owner decision). The audit log records that
    the view was opened, never the pairs.
    """
    eligible = draw_service.eligible_user_ids(db, event)
    assigns = draw_service.active_assignments(db, event)
    by_giver = {a.giver_user_id: a for a in assigns}
    santa_of = {a.recipient_user_id: a.giver_user_id for a in assigns}
    ids = set(eligible) | set(by_giver) | set(santa_of)
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(ids)))} if ids else {}
    wls = {w.user_id: w for w in db.scalars(select(Wishlist).where(Wishlist.event_id == event.id))}
    gifts = {g.user_id: g for g in db.scalars(select(GiftTracking).where(GiftTracking.event_id == event.id))}

    def brief(uid: int | None):
        u = users.get(uid) if uid else None
        return {"id": u.id, "full_name": u.full_name, "profile_image": u.profile_image} if u else None

    rows = []
    for uid in sorted(ids, key=lambda i: users[i].full_name.lower() if i in users else ""):
        u = users.get(uid)
        if not u:
            continue
        a = by_giver.get(uid)
        g = gifts.get(uid)
        wl_pct = completion_percent(wls.get(uid))
        status = (g.status if g else GiftStatus.PLANNING).value if a else None
        rows.append({
            "id": u.id, "full_name": u.full_name, "email": u.email, "profile_image": u.profile_image,
            "has_profile_photo": bool(u.profile_image), "has_childhood_photo": bool(u.childhood_photo),
            "last_login_at": u.last_login_at, "is_eligible": uid in set(eligible),
            "wishlist_percent": wl_pct, "wishlist_complete": wl_pct >= 100,
            "gives_to": brief(a.recipient_user_id) if a else None,
            "receives_from": brief(santa_of.get(uid)),
            "reveal_opened": bool(a and a.opened_at), "reveal_opened_at": a.opened_at if a else None,
            "gift_status": status, "gift_purchased": status in ("PURCHASED", "WRAPPED", "DELIVERED") if status else False,
            "gift_photo": bool(g and g.gift_photo), "gift_notes": g.notes if g else None,
            "gift_updated_at": g.updated_at if g else None,
            # "completed" = wishlist done, in the draw, and gift delivered
            "completed": bool(a and wl_pct >= 100 and status == "DELIVERED"),
        })
    audit(db, admin, "admin.view_tracker", "event", event.id, {"members": len(rows)})
    db.commit()
    return {
        "has_allocation": bool(assigns), "locked": event.allocation_locked, "reveal_enabled": event.reveal_enabled,
        "summary": {
            "members": len(rows), "completed": sum(r["completed"] for r in rows),
            "wishlists_complete": sum(r["wishlist_complete"] for r in rows),
            "gifts_purchased": sum(r["gift_purchased"] for r in rows),
            "gifts_delivered": sum(r["gift_status"] == "DELIVERED" for r in rows),
            "reveals_opened": sum(r["reveal_opened"] for r in rows),
        },
        "members": rows,
    }


@router.get("/gift-progress")
def gift_progress(event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Aggregates only: no names, no pairings."""
    return _gift_progress(db, event)


@router.get("/wishlist-stats")
def wishlist_stats(event: Event = Depends(current_event), db: Session = Depends(get_db)):
    return _wishlist_stats(db, event)


# ---------------------------------------------------------------- event
@router.get("/events/settings", response_model=EventAdminOut)
def get_settings(event: Event = Depends(current_event)):
    return event


@router.put("/events/settings", response_model=EventAdminOut)
def update_settings(body: EventSettingsIn, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    data = body.model_dump(exclude_unset=True)
    if data.pop("clear_event_date", False):
        event.event_date = None
    if data.pop("clear_gift_photo_deadline", False):
        event.gift_photo_deadline = None
    if data.pop("clear_registration_close", False):
        event.registration_close = None
    changed = []
    for field, value in data.items():
        if value is None and field not in ("venue", "description"):
            continue
        setattr(event, field, value)
        changed.append(field)
    audit(db, admin, "event.update", "event", event.id, {"fields": changed})
    db.commit()
    return event


# -------------------------------------------------------- announcements
@router.get("/announcements", response_model=list[AnnouncementOut])
def list_announcements(event: Event = Depends(current_event), db: Session = Depends(get_db)):
    return db.scalars(select(Announcement).where(Announcement.event_id == event.id).order_by(Announcement.id.desc())).all()


@router.post("/announcements", response_model=AnnouncementOut, status_code=201)
def create_announcement(body: AnnouncementIn, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    a = Announcement(event_id=event.id, title=body.title.strip(), content=body.content.strip(), created_by=admin.id)
    db.add(a)
    db.flush()
    if body.notify:
        ids = list(db.scalars(select(User.id).where(User.registration_status == RegistrationStatus.APPROVED, User.is_active.is_(True))))
        notify_many(db, ids, f"📣 {a.title}", a.content[:160], "announcement", "/announcements")
    audit(db, admin, "announcement.create", "announcement", a.id, {"notified": body.notify})
    db.commit()
    return a


def _announcement(db: Session, aid: int) -> Announcement:
    a = db.get(Announcement, aid)
    if a is None:
        raise AppError(404, "announcement_not_found", "Announcement not found.")
    return a


@router.put("/announcements/{aid}", response_model=AnnouncementOut)
def edit_announcement(aid: int, body: AnnouncementUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    a = _announcement(db, aid)
    for k, v in body.model_dump(exclude_unset=True).items():
        if v is not None:
            setattr(a, k, v.strip())
    audit(db, admin, "announcement.update", "announcement", a.id)
    db.commit()
    return a


@router.delete("/announcements/{aid}", response_model=Msg)
def delete_announcement(aid: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    a = _announcement(db, aid)
    db.delete(a)
    audit(db, admin, "announcement.delete", "announcement", aid)
    db.commit()
    return Msg(message="Announcement deleted.")


@router.post("/reminders", response_model=Msg)
def send_reminder(body: AnnouncementIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Event reminder: notification only (no announcement row)."""
    ids = list(db.scalars(select(User.id).where(User.registration_status == RegistrationStatus.APPROVED, User.is_active.is_(True))))
    notify_many(db, ids, f"⏰ {body.title.strip()}", body.content.strip()[:200], "reminder", "/dashboard")
    audit(db, admin, "reminder.send", "event", None, {"recipients": len(ids)})
    db.commit()
    return Msg(message=f"Reminder sent to {len(ids)} members.")


# ----------------------------------------------------------- audit logs
@router.get("/audit-logs")
def audit_logs(action: str | None = None, entity_type: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100), db: Session = Depends(get_db)):
    stmt = select(AuditLog, User.full_name).outerjoin(User, User.id == AuditLog.admin_user_id)
    if action:
        stmt = stmt.where(AuditLog.action.like(f"{action}%"))
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(AuditLog.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "items": [{"id": l.id, "admin_user_id": l.admin_user_id, "admin_name": name, "action": l.action, "entity_type": l.entity_type,
                   "entity_id": l.entity_id, "metadata": l.meta, "created_at": l.created_at} for l, name in rows],
        "total": total, "page": page, "page_size": page_size,
    }


# --------------------------------------------------------- moderation
@router.get("/reports")
def list_reports(status: ReportStatus | None = None, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100), db: Session = Depends(get_db)):
    """Only REPORTED messages are visible, and never with sender identity by default."""
    stmt = select(MessageReport, Message).join(Message, Message.id == MessageReport.message_id)
    if status:
        stmt = stmt.where(MessageReport.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(MessageReport.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return {
        "items": [{
            "id": r.id, "message_id": m.id, "message": m.message, "message_kind": m.kind, "message_hidden": m.is_hidden,
            "message_sent_at": m.created_at, "reason": r.reason, "status": r.status, "action": r.action,
            "resolution_note": r.resolution_note, "created_at": r.created_at, "reviewed_at": r.reviewed_at,
            "identity_disclosed": r.identity_disclosed_at is not None,
        } for r, m in rows],
        "total": total, "page": page, "page_size": page_size,
    }


@router.put("/reports/{report_id}", response_model=Msg)
def act_on_report(report_id: int, body: ReportAction, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    report = db.get(MessageReport, report_id)
    if report is None:
        raise AppError(404, "report_not_found", "Report not found.")
    if report.status != ReportStatus.OPEN:
        raise AppError(409, "report_closed", "This report was already handled.")
    msg = db.get(Message, report.message_id)
    if body.action == "HIDE_MESSAGE":
        msg.is_hidden = True
    elif body.action == "WARN_SENDER":
        msg.is_hidden = True
        notify_many(db, [msg.sender_user_id], "A message was removed", "A message you sent was reported and removed by a moderator. Please keep the exchange kind and respectful.", "moderation")
    report.status = ReportStatus.DISMISSED if body.action == "DISMISS" else ReportStatus.ACTIONED
    report.action, report.resolution_note, report.reviewed_by, report.reviewed_at = body.action, body.note, admin.id, utcnow()
    audit(db, admin, f"moderation.{body.action.lower()}", "message_report", report.id, {"message_id": msg.id})
    db.commit()
    return Msg(message="Report updated.")


@router.post("/reports/{report_id}/disclose")
def disclose_sender(report_id: int, body: DiscloseIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Policy-gated: reveals the sender of a REPORTED message only. Requires a justification and is audited."""
    report = db.get(MessageReport, report_id)
    if report is None:
        raise AppError(404, "report_not_found", "Report not found.")
    msg = db.get(Message, report.message_id)
    sender = db.get(User, msg.sender_user_id)
    report.identity_disclosed_at = utcnow()
    audit(db, admin, "moderation.disclose_sender", "message_report", report.id, {"message_id": msg.id, "justification": body.justification})
    db.commit()
    return {"sender_name": sender.full_name, "sender_email": sender.email}

"""Secret Santa draw lifecycle: generate -> lock -> reveal (+ exceptional reassignment).

Rules enforced here (and by DB constraints):
- only eligible participants (approved + active + eligible) are drawn
- the full allocation is built, validated and stored in ONE transaction
- previous batches are kept as history (is_active = false), never edited in place
- pairings are never returned by any function in this module
"""
import uuid

from sqlalchemy import case, func, select, update
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import utcnow
from app.models import (
    Assignment, Conversation, Event, EventParticipant, EventStatus, RegistrationStatus, User,
)
from app.services import allocation
from app.services.audit import audit
from app.services.notifications import notify_many

MIN_PARTICIPANTS = 2
REASSIGN_AFTER_REVEAL_PHRASE = "REASSIGN AFTER REVEAL"


def eligible_user_ids(db: Session, event: Event) -> list[int]:
    rows = db.scalars(
        select(User.id)
        .join(EventParticipant, EventParticipant.user_id == User.id)
        .where(
            EventParticipant.event_id == event.id,
            EventParticipant.approval_status == RegistrationStatus.APPROVED,
            EventParticipant.is_eligible.is_(True),
            User.registration_status == RegistrationStatus.APPROVED,
            User.is_active.is_(True),
        )
        .order_by(User.id)
    )
    return list(rows)


def active_assignments(db: Session, event: Event) -> list[Assignment]:
    return list(db.scalars(select(Assignment).where(Assignment.event_id == event.id, Assignment.is_active.is_(True))))


def _supersede_active(db: Session, event: Event, reason: str) -> None:
    db.execute(
        update(Assignment)
        .where(Assignment.event_id == event.id, Assignment.is_active.is_(True))
        .values(is_active=False, superseded_at=utcnow(), superseded_reason=reason[:500])
    )
    db.flush()  # free the partial unique indexes before inserting the new batch


def _create_batch(db: Session, event: Event, ids: list[int]) -> tuple[str, dict[int, int]]:
    mapping = allocation.generate_derangement(ids)
    checks = allocation.validate_allocation(ids, mapping)
    failed = [c.rule for c in checks if not c.passed]
    if failed:  # defensive: generator guarantees this
        raise AppError(500, "allocation_invalid", "Generated allocation failed validation: " + "; ".join(failed))
    batch = str(uuid.uuid4())
    for giver, recipient in mapping.items():
        db.add(Assignment(event_id=event.id, giver_user_id=giver, recipient_user_id=recipient, allocation_batch_id=batch))
    db.flush()
    event.current_batch_id = batch
    return batch, mapping


def _ensure_conversations(db: Session, event: Event) -> None:
    have = set(db.scalars(select(Conversation.assignment_id).where(Conversation.event_id == event.id)))
    for a in active_assignments(db, event):
        if a.id not in have:
            db.add(Conversation(event_id=event.id, assignment_id=a.id))


def current_validation(db: Session, event: Event) -> dict:
    """Validate the stored allocation against current eligibility. No pairings returned."""
    assigns = active_assignments(db, event)
    ids = eligible_user_ids(db, event)
    mapping = {a.giver_user_id: a.recipient_user_id for a in assigns}
    if not assigns:
        return {"has_allocation": False, "valid": False, "checks": [], "stale": False, "stale_reasons": []}
    checks = allocation.validate_allocation(sorted(mapping.keys()), mapping)
    drawn = set(mapping.keys())
    eligible = set(ids)
    stale_reasons = []
    if eligible - drawn:
        stale_reasons.append(f"{len(eligible - drawn)} eligible participant(s) are not in the draw")
    if drawn - eligible:
        stale_reasons.append(f"{len(drawn - eligible)} drawn participant(s) are no longer eligible")
    return {
        "has_allocation": True,
        "valid": all(c.passed for c in checks) and not stale_reasons,
        "checks": [{"rule": c.rule, "passed": c.passed} for c in checks],
        "stale": bool(stale_reasons),
        "stale_reasons": stale_reasons,
    }


def draw_history(db: Session, event: Event) -> list[dict]:
    rows = db.execute(
        select(
            Assignment.allocation_batch_id, func.count(Assignment.id), func.min(Assignment.created_at),
            func.max(case((Assignment.is_active.is_(True), 1), else_=0)),
            func.max(Assignment.superseded_at), func.max(Assignment.superseded_reason),
        ).where(Assignment.event_id == event.id).group_by(Assignment.allocation_batch_id).order_by(func.min(Assignment.created_at).desc())
    ).all()
    return [
        {"batch_id": b, "participants": n, "created_at": created, "active": bool(active), "superseded_at": sup, "reason": reason}
        for b, n, created, active, sup, reason in rows
    ]


# ---------------------------------------------------------------- generate
def generate(db: Session, event: Event, admin: User, confirm_regenerate: bool = False) -> dict:
    if event.allocation_locked:
        raise AppError(409, "allocation_locked", "The allocation is locked. Use the exceptional reassignment workflow.")
    ids = eligible_user_ids(db, event)
    if len(ids) < MIN_PARTICIPANTS:
        raise AppError(422, "not_enough_participants", f"At least {MIN_PARTICIPANTS} eligible participants are required (found {len(ids)}).")
    existing = active_assignments(db, event)
    if existing and not confirm_regenerate:
        raise AppError(409, "draw_exists", "A draw already exists. Confirm to replace it (the old one is kept in history).")
    if existing:
        _supersede_active(db, event, "Regenerated before locking")
    batch, _ = _create_batch(db, event, ids)
    event.event_status = EventStatus.DRAWN
    audit(db, admin, "draw.generate", "event", event.id, {"batch_id": batch, "participants": len(ids), "regenerated": bool(existing)})
    db.commit()
    return {"batch_id": batch, "participants": len(ids)}


# -------------------------------------------------------------------- lock
def lock(db: Session, event: Event, admin: User) -> None:
    if event.allocation_locked:
        raise AppError(409, "already_locked", "The allocation is already locked.")
    state = current_validation(db, event)
    if not state["has_allocation"]:
        raise AppError(409, "no_allocation", "Generate the draw before locking it.")
    if not state["valid"]:
        raise AppError(409, "allocation_invalid", "The draw is out of date or invalid: " + "; ".join(state["stale_reasons"] or ["validation failed"]) + ". Regenerate it first.")
    event.allocation_locked = True
    event.locked_at = utcnow()
    event.event_status = EventStatus.LOCKED
    _ensure_conversations(db, event)
    audit(db, admin, "draw.lock", "event", event.id, {"batch_id": event.current_batch_id})
    db.commit()


# ------------------------------------------------------------------ reveal
def reveal(db: Session, event: Event, admin: User) -> int:
    if not event.allocation_locked:
        raise AppError(409, "not_locked", "Lock the allocation before enabling the reveal.")
    if event.reveal_enabled:
        raise AppError(409, "already_revealed", "The reveal is already enabled.")
    event.reveal_enabled = True
    event.revealed_at = utcnow()
    event.event_status = EventStatus.REVEALED
    givers = [a.giver_user_id for a in active_assignments(db, event)]
    notify_many(db, givers, "Your Secret Santa mystery is revealed! 🎁", "Open your dashboard to discover who you are gifting this Christmas.", "reveal", "/secret-santa")
    audit(db, admin, "draw.reveal", "event", event.id, {"notified": len(givers)})
    db.commit()
    return len(givers)


# ---------------------------------------------------------------- reassign
def reassign(
    db: Session, event: Event, admin: User, remove_user_ids: list[int], reason: str,
    confirm: bool, confirmation_text: str | None, dry_run: bool,
) -> dict:
    """Exceptional full re-draw after the allocation was locked. History is preserved."""
    if not event.allocation_locked:
        raise AppError(409, "not_locked", "Allocation is not locked yet - simply regenerate the draw instead.")
    remove = set(remove_user_ids)
    eligible = eligible_user_ids(db, event)
    remaining = [u for u in eligible if u not in remove]
    unknown = remove - set(eligible)
    if unknown:
        raise AppError(422, "unknown_participants", "Some users to remove are not eligible participants.")
    if len(remaining) < MIN_PARTICIPANTS:
        raise AppError(422, "not_enough_participants", f"Only {len(remaining)} participant(s) would remain; at least {MIN_PARTICIPANTS} are needed.")

    consequences = {
        "revealed": event.reveal_enabled,
        "participants_after": len(remaining),
        "removed": len(remove),
        "everyone_gets_new_recipient": True,
        "chats_archived": True,
        "message": (
            "EVERY participant will receive a NEW recipient. Previous assignments, chat threads and "
            "gift progress tied to them are archived and no longer accessible to members."
            + (" Members have ALREADY seen their recipients; they will be notified of the change." if event.reveal_enabled else "")
        ),
        "required_confirmation_text": REASSIGN_AFTER_REVEAL_PHRASE if event.reveal_enabled else None,
    }
    if dry_run:
        return {"dry_run": True, **consequences}

    if not confirm:
        raise AppError(422, "confirmation_required", "Explicit confirmation is required.")
    if len(reason.strip()) < (20 if event.reveal_enabled else 10):
        raise AppError(422, "reason_required", "Provide a clear reason for the audit trail.")
    if event.reveal_enabled and (confirmation_text or "").strip() != REASSIGN_AFTER_REVEAL_PHRASE:
        raise AppError(422, "confirmation_text_required", f'Type "{REASSIGN_AFTER_REVEAL_PHRASE}" to confirm a post-reveal reassignment.')

    if remove:
        db.execute(
            update(EventParticipant).where(EventParticipant.event_id == event.id, EventParticipant.user_id.in_(remove))
            .values(is_eligible=False)
        )
    _supersede_active(db, event, f"Exceptional reassignment: {reason.strip()}")
    batch, _ = _create_batch(db, event, remaining)
    _ensure_conversations(db, event)
    if event.reveal_enabled:
        notify_many(db, remaining, "Your Secret Santa assignment has changed", "The club admin made an exceptional change to the draw. Open your dashboard to see your new recipient.", "reassign", "/secret-santa")
    audit(db, admin, "draw.reassign", "event", event.id, {
        "batch_id": batch, "removed_user_ids": sorted(remove), "participants": len(remaining),
        "reason": reason.strip(), "after_reveal": event.reveal_enabled,
    })
    db.commit()
    return {"dry_run": False, "batch_id": batch, **consequences}


def status(db: Session, event: Event) -> dict:
    ids = eligible_user_ids(db, event)
    validation = current_validation(db, event)
    pending = db.scalar(
        select(func.count()).select_from(EventParticipant).where(
            EventParticipant.event_id == event.id, EventParticipant.approval_status == RegistrationStatus.PENDING)
    )
    return {
        "event_status": event.event_status,
        "eligible_count": len(ids),
        "min_required": MIN_PARTICIPANTS,
        "pending_registrations": pending,
        "has_allocation": validation["has_allocation"],
        "batch_id": event.current_batch_id if validation["has_allocation"] else None,
        "allocation_locked": event.allocation_locked,
        "reveal_enabled": event.reveal_enabled,
        "validation": validation,
        "can_generate": (not event.allocation_locked) and len(ids) >= MIN_PARTICIPANTS,
        "can_lock": validation["has_allocation"] and validation["valid"] and not event.allocation_locked,
        "can_reveal": event.allocation_locked and not event.reveal_enabled,
        "can_reassign": event.allocation_locked,
        "history": draw_history(db, event),
    }


# ---------------------------------------------------------------- live reveal (in-room, admin driven)
def live_reveal_members(db: Session, event: Event) -> list[dict]:
    """Members that have a Santa, plus whether their live reveal already ran. Never says who the Santa is."""
    from app.models import AuditLog

    if not event.allocation_locked:
        raise AppError(409, "not_locked", "Lock the allocation first.")
    done: dict[str, bool] = {}
    for row in db.scalars(select(AuditLog).where(AuditLog.action == "live_reveal.result").order_by(AuditLog.id)):
        done[row.entity_id or ""] = bool((row.meta or {}).get("correct"))
    out = []
    for a in active_assignments(db, event):
        u = db.get(User, a.recipient_user_id)
        out.append({"user_id": u.id, "full_name": u.full_name, "profile_image": u.profile_image,
                    "result": (None if str(u.id) not in done else ("correct" if done[str(u.id)] else "wrong"))})
    out.sort(key=lambda r: r["full_name"].lower())
    return out


def live_reveal_start(db: Session, event: Event, admin: User, recipient_id: int) -> dict:
    """Return ONLY the Santa's photos for this recipient. No name, no id - and the pairing is not logged."""
    from app.models import GiftTracking

    if not event.allocation_locked:
        raise AppError(409, "not_locked", "Lock the allocation first.")
    a = db.scalar(select(Assignment).where(
        Assignment.event_id == event.id, Assignment.recipient_user_id == recipient_id, Assignment.is_active.is_(True)))
    if a is None:
        raise AppError(404, "no_santa", "This member has no Secret Santa in the draw.")
    santa = db.get(User, a.giver_user_id)
    g = db.scalar(select(GiftTracking).where(GiftTracking.event_id == event.id, GiftTracking.user_id == a.giver_user_id))
    audit(db, admin, "live_reveal.start", "user", recipient_id, {})
    db.commit()
    return {"childhood_photo": santa.childhood_photo, "gift_photo": g.gift_photo if g else None}


def live_reveal_result(db: Session, event: Event, admin: User, recipient_id: int, correct: bool) -> None:
    if not event.allocation_locked:
        raise AppError(409, "not_locked", "Lock the allocation first.")
    audit(db, admin, "live_reveal.result", "user", recipient_id, {"correct": correct})
    db.commit()

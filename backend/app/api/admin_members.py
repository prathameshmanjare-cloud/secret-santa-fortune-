import csv
import io

from fastapi import APIRouter, Depends, File, Query, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, require_admin
from app.core.errors import AppError
from app.models import Assignment, Event, EventParticipant, RegistrationStatus, Role, User
from app.schemas.admin import AdminMemberCreate, AdminMemberOut, AdminMemberUpdate, ImportResult, RejectIn
from app.schemas.common import Message, Page
from app.services.audit import audit
from app.services.event_service import ensure_participant
from app.services.notifications import notify
from app.utils.email import normalize_email

router = APIRouter(prefix="/admin", tags=["Admin - members"], dependencies=[Depends(require_admin)])
MAX_CSV_BYTES = 1024 * 1024
MAX_CSV_ROWS = 1000


def _out(user: User, part: EventParticipant | None) -> AdminMemberOut:
    o = AdminMemberOut.model_validate(user)
    o.is_eligible = bool(part and part.is_eligible and part.approval_status == RegistrationStatus.APPROVED)
    return o


def _participant(db: Session, event: Event, user_id: int) -> EventParticipant | None:
    return db.scalar(select(EventParticipant).where(EventParticipant.event_id == event.id, EventParticipant.user_id == user_id))


def _guard_locked(db: Session, event: Event, user_id: int, what: str) -> None:
    if not event.allocation_locked:
        return
    in_draw = db.scalar(select(Assignment.id).where(
        Assignment.event_id == event.id, Assignment.is_active.is_(True),
        (Assignment.giver_user_id == user_id) | (Assignment.recipient_user_id == user_id)))
    if in_draw is not None:
        raise AppError(409, "in_locked_draw", f"This member is part of the locked draw; {what} requires the exceptional reassignment workflow.")


def _admin_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.role == Role.ADMIN, User.is_active.is_(True))) or 0


@router.get("/members", response_model=Page[AdminMemberOut])
def list_members(
    q: str | None = None, status: RegistrationStatus | None = None, role: Role | None = None,
    is_active: bool | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
    event: Event = Depends(current_event), db: Session = Depends(get_db),
):
    stmt = select(User, EventParticipant).outerjoin(
        EventParticipant, (EventParticipant.user_id == User.id) & (EventParticipant.event_id == event.id))
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(like), User.email.ilike(like)))
    if status:
        stmt = stmt.where(User.registration_status == status)
    if role:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(User.id.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    return Page(items=[_out(u, p) for u, p in rows], total=total, page=page, page_size=page_size)


@router.get("/registrations", response_model=Page[AdminMemberOut])
def pending_registrations(page: int = Query(1, ge=1), page_size: int = Query(50, ge=1, le=100),
                          event: Event = Depends(current_event), db: Session = Depends(get_db)):
    stmt = select(User).where(User.registration_status == RegistrationStatus.PENDING)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(User.id).offset((page - 1) * page_size).limit(page_size)).all()
    return Page(items=[_out(u, _participant(db, event, u.id)) for u in rows], total=total, page=page, page_size=page_size)


@router.post("/members", response_model=AdminMemberOut, status_code=201)
def create_member(body: AdminMemberCreate, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    email = normalize_email(body.email)
    if db.scalar(select(User.id).where(User.email == email)):
        raise AppError(409, "already_registered", "A member with this email already exists.")
    user = User(full_name=body.full_name, email=email, membership_info=body.membership_info,
                role=body.role, registration_status=RegistrationStatus.APPROVED)
    db.add(user)
    db.flush()
    part = ensure_participant(db, event, user, RegistrationStatus.APPROVED)
    audit(db, admin, "member.create", "user", user.id, {"role": user.role})
    db.commit()
    return _out(user, part)


@router.put("/members/{user_id}", response_model=AdminMemberOut)
def update_member(user_id: int, body: AdminMemberUpdate, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "member_not_found", "Member not found.")
    data = body.model_dump(exclude_unset=True)
    part = _participant(db, event, user.id)
    changes = {}
    if user.id == admin.id and (data.get("is_active") is False or (data.get("role") and data["role"] != Role.ADMIN)):
        raise AppError(409, "self_lockout", "You cannot deactivate or demote yourself.")
    if data.get("is_active") is False or data.get("is_eligible") is False:
        _guard_locked(db, event, user.id, "removing them")
    if data.get("role") == Role.MEMBER and user.role == Role.ADMIN and _admin_count(db) <= 1:
        raise AppError(409, "last_admin", "There must be at least one administrator.")
    for f in ("full_name", "membership_info", "is_active", "role"):
        if f in data and data[f] is not None or (f == "membership_info" and f in data):
            if getattr(user, f) != data[f]:
                changes[f] = [str(getattr(user, f)), str(data[f])]
            setattr(user, f, data[f])
    if "is_eligible" in data and data["is_eligible"] is not None:
        part = part or ensure_participant(db, event, user, user.registration_status)
        part.is_eligible = data["is_eligible"]
        changes["is_eligible"] = data["is_eligible"]
    audit(db, admin, "member.update", "user", user.id, {"changes": list(changes)})
    db.commit()
    return _out(user, part)


@router.delete("/members/{user_id}", response_model=Message)
def deactivate_member(user_id: int, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """Soft delete: the account is deactivated (history is preserved)."""
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "member_not_found", "Member not found.")
    if user.id == admin.id:
        raise AppError(409, "self_lockout", "You cannot deactivate yourself.")
    if user.role == Role.ADMIN and _admin_count(db) <= 1:
        raise AppError(409, "last_admin", "There must be at least one administrator.")
    _guard_locked(db, event, user.id, "deactivating them")
    user.is_active = False
    audit(db, admin, "member.deactivate", "user", user.id)
    db.commit()
    return Message(message="Member deactivated.")


@router.post("/registrations/{user_id}/approve", response_model=AdminMemberOut)
def approve(user_id: int, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "member_not_found", "Registration not found.")
    if user.registration_status == RegistrationStatus.APPROVED:
        raise AppError(409, "already_approved", "Already approved.")
    user.registration_status = RegistrationStatus.APPROVED
    user.is_active = True
    part = ensure_participant(db, event, user, RegistrationStatus.APPROVED)
    notify(db, user.id, "You're in! 🎄", "Your Secret Santa registration has been approved.", "approval", "/dashboard")
    audit(db, admin, "registration.approve", "user", user.id)
    db.commit()
    return _out(user, part)


@router.post("/registrations/{user_id}/reject", response_model=AdminMemberOut)
def reject(user_id: int, body: RejectIn | None = None, admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if user is None:
        raise AppError(404, "member_not_found", "Registration not found.")
    if user.role == Role.ADMIN:
        raise AppError(409, "cannot_reject_admin", "Administrators cannot be rejected.")
    _guard_locked(db, event, user.id, "rejecting them")
    user.registration_status = RegistrationStatus.REJECTED
    part = ensure_participant(db, event, user, RegistrationStatus.REJECTED)
    audit(db, admin, "registration.reject", "user", user.id, {"reason": body.reason if body else None})
    db.commit()
    return _out(user, part)


# ---------------------------------------------------------------- CSV
@router.post("/members/import", response_model=ImportResult)
async def import_members(file: UploadFile = File(...), admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    """CSV columns: full_name, email, membership_info (optional)."""
    raw = await file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise AppError(413, "file_too_large", "CSV must be under 1 MB.")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise AppError(422, "invalid_csv", "CSV must be UTF-8 encoded.")
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise AppError(422, "invalid_csv", "The CSV is empty.")
    reader.fieldnames = [h.strip().lower().replace(" ", "_") for h in reader.fieldnames]
    if not {"full_name", "email"} <= set(reader.fieldnames):
        raise AppError(422, "invalid_csv", "CSV needs at least the columns: full_name, email.")

    created, skipped, errors, seen = 0, [], [], set()
    for i, row in enumerate(reader, start=2):
        if i - 1 > MAX_CSV_ROWS:
            raise AppError(422, "too_many_rows", f"A maximum of {MAX_CSV_ROWS} rows is allowed.")
        name = " ".join((row.get("full_name") or "").split())
        try:
            if len(name) < 2:
                raise AppError(422, "invalid_name", "Name is required.")
            email = normalize_email(row.get("email") or "")
        except AppError as e:
            errors.append({"row": i, "error": e.message})
            continue
        if email in seen or db.scalar(select(User.id).where(User.email == email)):
            skipped.append({"row": i, "email": email, "reason": "Already exists"})
            continue
        seen.add(email)
        user = User(full_name=name, email=email, membership_info=(row.get("membership_info") or "").strip()[:255] or None,
                    registration_status=RegistrationStatus.APPROVED)
        db.add(user)
        db.flush()
        ensure_participant(db, event, user, RegistrationStatus.APPROVED)
        created += 1
    audit(db, admin, "member.import", "user", None, {"created": created, "skipped": len(skipped), "errors": len(errors)})
    db.commit()
    return ImportResult(created=created, skipped=skipped, errors=errors)


def _csv_safe(v) -> str:
    s = "" if v is None else str(v)
    return "'" + s if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s  # neutralise spreadsheet formulas


@router.get("/members/export")
def export_members(admin: User = Depends(require_admin), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    rows = db.execute(select(User, EventParticipant).outerjoin(
        EventParticipant, (EventParticipant.user_id == User.id) & (EventParticipant.event_id == event.id)).order_by(User.id)).all()
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["full_name", "email", "membership_info", "role", "registration_status", "is_active", "eligible", "joined"])
    for u, p in rows:
        w.writerow([_csv_safe(x) for x in (u.full_name, u.email, u.membership_info, u.role.value,
                                           u.registration_status.value, u.is_active, bool(p and p.is_eligible), u.created_at.date().isoformat() if u.created_at else "")])
    audit(db, admin, "member.export", "user", None, {"rows": len(rows)})
    db.commit()
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": 'attachment; filename="secret-santa-members.csv"'})

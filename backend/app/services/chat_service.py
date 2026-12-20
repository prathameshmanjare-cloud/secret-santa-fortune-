"""Conversation access + anonymous serialisation shared by REST and WebSocket."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.core.security import utcnow
from app.models import Assignment, Conversation, Event, Message, User
from app.services.notifications import notify

ROLE_SANTA = "santa"
ROLE_RECIPIENT = "recipient"


def first_name(user: User) -> str:
    return user.full_name.split()[0]


def load_for_user(db: Session, event: Event, conversation_id: int, user: User) -> tuple[Conversation, Assignment, str]:
    """Return (conversation, assignment, my_role) or raise. 404 hides existence from outsiders."""
    if not event.reveal_enabled:
        raise AppError(403, "reveal_not_enabled", "Messaging opens when the Secret Santa reveal is enabled.")
    conv = db.get(Conversation, conversation_id)
    assignment = db.get(Assignment, conv.assignment_id) if conv else None
    if conv is None or assignment is None or not assignment.is_active or user.id not in (assignment.giver_user_id, assignment.recipient_user_id):
        raise AppError(404, "conversation_not_found", "Conversation not found.")
    role = ROLE_SANTA if assignment.giver_user_id == user.id else ROLE_RECIPIENT
    return conv, assignment, role


def serialize_message(m: Message, viewer_id: int, viewer_role: str, recipient: User) -> dict:
    mine = m.sender_user_id == viewer_id
    if mine:
        label = "You"
    else:
        label = "Secret Santa" if viewer_role == ROLE_RECIPIENT else first_name(recipient)
    return {
        "id": m.id, "conversation_id": m.conversation_id,
        "message": "This message was removed by a moderator." if m.is_hidden else m.message,
        "kind": m.kind, "created_at": m.created_at, "read_at": m.read_at,
        "is_mine": mine, "sender_label": label, "removed": m.is_hidden,
    }


def unread_count(db: Session, conv_id: int, viewer_id: int) -> int:
    return db.scalar(
        select(func.count()).select_from(Message).where(
            Message.conversation_id == conv_id, Message.sender_user_id != viewer_id,
            Message.read_at.is_(None), Message.is_hidden.is_(False))
    ) or 0


def summarize(db: Session, conv: Conversation, assignment: Assignment, role: str, viewer: User) -> dict:
    recipient = db.get(User, assignment.recipient_user_id)
    last = db.scalar(select(Message).where(Message.conversation_id == conv.id, Message.is_hidden.is_(False)).order_by(Message.id.desc()).limit(1))
    return {
        "id": conv.id, "my_role": role,
        "counterpart_label": "Your Secret Santa" if role == ROLE_RECIPIENT else recipient.full_name,
        "counterpart_image": recipient.profile_image if role == ROLE_SANTA else None,
        "unread_count": unread_count(db, conv.id, viewer.id),
        "last_message": last.message[:80] if last else None,
        "last_message_at": last.created_at if last else None,
    }


def mark_read(db: Session, conv_id: int, viewer_id: int) -> list[int]:
    rows = list(db.scalars(select(Message).where(
        Message.conversation_id == conv_id, Message.sender_user_id != viewer_id, Message.read_at.is_(None))))
    now = utcnow()
    for m in rows:
        m.read_at = now
    return [m.id for m in rows]


def create_message(db: Session, conv: Conversation, assignment: Assignment, sender: User, text: str, kind: str) -> tuple[Message, dict[int, dict]]:
    """Persist a message + notify the other party. Returns (message, {user_id: payload for that viewer})."""
    # hints are only for the Secret Santa; a recipient cannot send one
    if kind == "hint" and sender.id != assignment.giver_user_id:
        kind = "text"
    msg = Message(conversation_id=conv.id, sender_user_id=sender.id, message=text, kind=kind)
    db.add(msg)
    db.flush()
    other_id = assignment.recipient_user_id if sender.id == assignment.giver_user_id else assignment.giver_user_id
    sender_is_santa = sender.id == assignment.giver_user_id
    already = db.scalar(select(func.count()).select_from(Message).where(
        Message.conversation_id == conv.id, Message.sender_user_id == sender.id, Message.read_at.is_(None), Message.id != msg.id))
    if not already:  # avoid a notification per message while the other side hasn't read yet
        notify(db, other_id,
               "A message from your Secret Santa 🎅" if sender_is_santa else "Your recipient replied 🎁",
               "You have a new anonymous message.", "message", f"/chat/{conv.id}")
    db.commit()
    db.refresh(msg)
    recipient = db.get(User, assignment.recipient_user_id)
    payloads = {
        assignment.giver_user_id: serialize_message(msg, assignment.giver_user_id, ROLE_SANTA, recipient),
        assignment.recipient_user_id: serialize_message(msg, assignment.recipient_user_id, ROLE_RECIPIENT, recipient),
    }
    return msg, payloads

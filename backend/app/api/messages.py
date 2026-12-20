from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_event, require_member
from app.core.errors import AppError
from app.core.ratelimit import check
from app.models import Assignment, Conversation, Event, Message, MessageReport, User
from app.schemas.common import Message as Msg
from app.schemas.messaging import ConversationDetail, ConversationOut, MessageIn, MessageOut, ReportIn
from app.services import chat_service as chat
from app.websockets.manager import manager

router = APIRouter(prefix="/messages", tags=["Anonymous messaging"])

MSG_LIMIT = (20, 60)  # per user per minute


@router.get("/conversations", response_model=list[ConversationOut])
def conversations(user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    if not event.reveal_enabled:
        return []
    rows = db.execute(
        select(Conversation, Assignment).join(Assignment, Assignment.id == Conversation.assignment_id).where(
            Assignment.event_id == event.id, Assignment.is_active.is_(True),
            (Assignment.giver_user_id == user.id) | (Assignment.recipient_user_id == user.id))
    ).all()
    return [chat.summarize(db, c, a, chat.ROLE_SANTA if a.giver_user_id == user.id else chat.ROLE_RECIPIENT, user) for c, a in rows]


@router.post("/report", response_model=Msg, status_code=201)
def report_message(body: ReportIn, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    msg = db.get(Message, body.message_id)
    if msg is None:
        raise AppError(404, "message_not_found", "Message not found.")
    chat.load_for_user(db, event, msg.conversation_id, user)  # must be a participant
    if msg.sender_user_id == user.id:
        raise AppError(422, "cannot_report_own", "You cannot report your own message.")
    db.add(MessageReport(message_id=msg.id, reporter_user_id=user.id, reason=body.reason.strip()))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise AppError(409, "already_reported", "You already reported this message.")
    return Msg(message="Thanks - the club admins will review this message.")


@router.get("/{conversation_id}", response_model=ConversationDetail)
def conversation(conversation_id: int, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    conv, assignment, role = chat.load_for_user(db, event, conversation_id, user)
    read_ids = chat.mark_read(db, conv.id, user.id)
    db.commit()
    recipient = db.get(User, assignment.recipient_user_id)
    msgs = db.scalars(select(Message).where(Message.conversation_id == conv.id).order_by(Message.id)).all()
    if read_ids:
        other = assignment.recipient_user_id if role == chat.ROLE_SANTA else assignment.giver_user_id
        manager.push_from_thread(conv.id, {other: {"type": "read", "message_ids": read_ids}})
    return ConversationDetail(
        conversation=chat.summarize(db, conv, assignment, role, user),
        messages=[MessageOut(**chat.serialize_message(m, user.id, role, recipient)) for m in msgs],
    )


@router.post("/{conversation_id}", response_model=MessageOut, status_code=201)
def send(conversation_id: int, body: MessageIn, user: User = Depends(require_member), event: Event = Depends(current_event), db: Session = Depends(get_db)):
    check(f"msg:{user.id}", *MSG_LIMIT)
    conv, assignment, role = chat.load_for_user(db, event, conversation_id, user)
    msg, payloads = chat.create_message(db, conv, assignment, user, body.message, body.kind)
    other = assignment.recipient_user_id if role == chat.ROLE_SANTA else assignment.giver_user_id
    manager.push_from_thread(conv.id, {other: {"type": "message", "message": payloads[other]}})
    return MessageOut(**payloads[user.id])

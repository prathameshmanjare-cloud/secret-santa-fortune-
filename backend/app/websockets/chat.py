"""/api/ws/chat/{conversation_id}

Protocol (JSON):
  client -> {"type":"auth","token":"<access jwt>"}   must be the FIRST frame, within 10s
  client -> {"type":"message","message":"hi","kind":"text|hint"}
  client -> {"type":"read"}
  client -> {"type":"ping"}
  server -> {"type":"ready","my_role":"santa|recipient"} | {"type":"message",...} | {"type":"read",...} | {"type":"error",...}

Auth is a first frame (not a URL query) so tokens never land in server logs.
Close codes: 4401 unauthenticated, 4403 forbidden, 4429 rate limited, 4400 bad frame.
"""
import asyncio
import json
import logging

from anyio import to_thread
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.core import db as dbmod
from app.core.config import settings
from app.core.errors import AppError
from app.core.ratelimit import check
from app.core.security import decode_access_token
from app.models import RegistrationStatus, User
from app.schemas.messaging import MessageIn
from app.services import chat_service as chat
from app.services.event_service import get_event
from app.websockets.manager import manager

log = logging.getLogger("ws")
router = APIRouter()
AUTH_TIMEOUT = 10


def _authenticate(token: str, conversation_id: int) -> tuple[int, str, int, int]:
    """Sync DB work. Returns (user_id, role, giver_id, recipient_id) or raises AppError."""
    payload = decode_access_token(token)
    with dbmod.SessionLocal() as db:
        user = db.get(User, int(payload["sub"]))
        if user is None or not user.is_active or user.registration_status != RegistrationStatus.APPROVED:
            raise AppError(401, "invalid_token", "Not authenticated")
        event = get_event(db)
        _, assignment, role = chat.load_for_user(db, event, conversation_id, user)
        return user.id, role, assignment.giver_user_id, assignment.recipient_user_id


def _send_message(user_id: int, conversation_id: int, text: str, kind: str) -> dict[int, dict]:
    with dbmod.SessionLocal() as db:
        user = db.get(User, user_id)
        event = get_event(db)
        conv, assignment, _ = chat.load_for_user(db, event, conversation_id, user)  # re-validate every send
        _, payloads = chat.create_message(db, conv, assignment, user, text, kind)
        return payloads


def _mark_read(user_id: int, conversation_id: int) -> list[int]:
    with dbmod.SessionLocal() as db:
        user = db.get(User, user_id)
        event = get_event(db)
        conv, _, _ = chat.load_for_user(db, event, conversation_id, user)
        ids = chat.mark_read(db, conv.id, user_id)
        db.commit()
        return ids


@router.websocket("/ws/chat/{conversation_id}")
async def chat_ws(websocket: WebSocket, conversation_id: int):
    origin = websocket.headers.get("origin")
    if origin and settings.cors_origin_list and origin.rstrip("/") not in settings.cors_origin_list:
        await websocket.close(code=4403)
        return
    await websocket.accept()

    # ---- authenticate (first frame) ----
    try:
        raw = await asyncio.wait_for(websocket.receive_text(), AUTH_TIMEOUT)
        frame = json.loads(raw)
        if frame.get("type") != "auth" or not isinstance(frame.get("token"), str):
            raise ValueError
        user_id, role, giver_id, recipient_id = await to_thread.run_sync(_authenticate, frame["token"], conversation_id)
    except AppError as e:
        await websocket.close(code=4401 if e.status_code == 401 else 4403)
        return
    except (asyncio.TimeoutError, ValueError, json.JSONDecodeError, WebSocketDisconnect):
        try:
            await websocket.close(code=4401)
        except RuntimeError:
            pass
        return

    manager.join(conversation_id, user_id, websocket)
    other_id = recipient_id if user_id == giver_id else giver_id
    await websocket.send_json({"type": "ready", "my_role": role})
    try:
        while True:
            try:
                frame = json.loads(await websocket.receive_text())
            except json.JSONDecodeError:
                await websocket.close(code=4400)
                return
            kind = frame.get("type") if isinstance(frame, dict) else None
            try:
                if kind == "message":
                    check(f"msg:{user_id}", 20, 60)
                    body = MessageIn(message=frame.get("message", ""), kind=frame.get("kind", "text"))
                    payloads = await to_thread.run_sync(_send_message, user_id, conversation_id, body.message, body.kind)
                    await manager.send_to_user(conversation_id, user_id, {"type": "message", "message": payloads[user_id]})
                    await manager.send_to_user(conversation_id, other_id, {"type": "message", "message": payloads[other_id]})
                elif kind == "read":
                    ids = await to_thread.run_sync(_mark_read, user_id, conversation_id)
                    if ids:
                        await manager.send_to_user(conversation_id, other_id, {"type": "read", "message_ids": ids})
                elif kind == "ping":
                    await websocket.send_json({"type": "pong"})
                else:
                    await websocket.send_json({"type": "error", "code": "unknown_frame", "message": "Unknown frame type."})
            except ValidationError:
                await websocket.send_json({"type": "error", "code": "invalid_message", "message": "Message must be 1-1000 characters."})
            except AppError as e:
                if e.status_code == 429:
                    await websocket.send_json({"type": "error", "code": "rate_limited", "message": e.message})
                else:  # access revoked mid-session (e.g. reassignment)
                    await websocket.close(code=4403)
                    return
    except WebSocketDisconnect:
        pass
    finally:
        manager.leave(conversation_id, websocket)

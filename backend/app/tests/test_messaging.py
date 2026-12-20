import pytest
from sqlalchemy import select
from starlette.websockets import WebSocketDisconnect

from app.models import Assignment, Conversation, Message
from app.tests.conftest import auth, make_user, recipient_of, token_for


def conv_of(db, giver) -> Conversation:
    a = db.scalar(select(Assignment).where(Assignment.giver_user_id == giver.id, Assignment.is_active.is_(True)))
    return db.scalar(select(Conversation).where(Conversation.assignment_id == a.id))


def test_messaging_closed_before_reveal(client, locked):
    assert client.get("/api/messages/conversations", headers=auth(locked[1])).json() == []


def test_each_participant_sees_exactly_their_two_conversations(client, db, revealed):
    for u in revealed:
        convs = client.get("/api/messages/conversations", headers=auth(u)).json()
        assert sorted(c["my_role"] for c in convs) == ["recipient", "santa"]


def test_unrelated_user_cannot_read_or_write_conversation(client, db, revealed):
    giver = revealed[1]
    conv = conv_of(db, giver)
    rec = recipient_of(db, giver)
    outsider = next(u for u in revealed if u.id not in (giver.id, rec.id))
    assert client.get(f"/api/messages/{conv.id}", headers=auth(outsider)).status_code == 404
    assert client.post(f"/api/messages/{conv.id}", json={"message": "hi"}, headers=auth(outsider)).status_code == 404
    stranger = make_user(db, "Not Participating", eligible=False)
    assert client.get(f"/api/messages/{conv.id}", headers=auth(stranger)).status_code == 404
    assert client.get(f"/api/messages/{conv.id}").status_code == 401


def test_sender_identity_hidden_from_recipient(client, db, revealed):
    giver = revealed[1]
    rec = recipient_of(db, giver)
    conv = conv_of(db, giver)
    sent = client.post(f"/api/messages/{conv.id}", json={"message": "I love your taste in books", "kind": "hint"}, headers=auth(giver))
    assert sent.status_code == 201 and sent.json()["sender_label"] == "You"

    view = client.get(f"/api/messages/{conv.id}", headers=auth(rec))
    body = view.json()
    assert body["conversation"]["my_role"] == "recipient"
    assert body["conversation"]["counterpart_label"] == "Your Secret Santa"
    assert body["conversation"]["counterpart_image"] is None
    m = body["messages"][0]
    assert m["sender_label"] == "Secret Santa" and m["is_mine"] is False and m["kind"] == "hint"
    for leak in (giver.full_name, giver.email, "sender_user_id", "giver", "user_id"):
        assert leak not in view.text

    # notification to the recipient is anonymous too
    notes = client.get("/api/notifications", headers=auth(rec)).text
    assert giver.full_name not in notes and giver.email not in notes


def test_giver_sees_recipient_name_and_replies_are_labelled(client, db, revealed):
    giver = revealed[1]
    rec = recipient_of(db, giver)
    conv = conv_of(db, giver)
    client.post(f"/api/messages/{conv.id}", json={"message": "Hello!"}, headers=auth(giver))
    client.post(f"/api/messages/{conv.id}", json={"message": "Who are you? 😄"}, headers=auth(rec))
    msgs = client.get(f"/api/messages/{conv.id}", headers=auth(giver)).json()["messages"]
    assert [m["sender_label"] for m in msgs] == ["You", rec.full_name.split()[0]]
    assert msgs[1]["message"] == "Who are you? 😄"                                    # emoji round-trips


def test_recipient_cannot_send_hint_kind(client, db, revealed):
    giver = revealed[1]
    rec = recipient_of(db, giver)
    conv = conv_of(db, giver)
    r = client.post(f"/api/messages/{conv.id}", json={"message": "hey", "kind": "hint"}, headers=auth(rec))
    assert r.json()["kind"] == "text"


def test_unread_counts_and_read_receipts(client, db, revealed):
    giver = revealed[1]
    rec = recipient_of(db, giver)
    conv = conv_of(db, giver)
    for t in ("one", "two"):
        client.post(f"/api/messages/{conv.id}", json={"message": t}, headers=auth(giver))
    summary = [c for c in client.get("/api/messages/conversations", headers=auth(rec)).json() if c["id"] == conv.id][0]
    assert summary["unread_count"] == 2
    assert client.get("/api/members/me/dashboard", headers=auth(rec)).json()["unread_messages"] >= 2
    assert all(m["read_at"] is None for m in client.get(f"/api/messages/{conv.id}", headers=auth(giver)).json()["messages"])
    client.get(f"/api/messages/{conv.id}", headers=auth(rec))                         # opening marks read
    after = client.get(f"/api/messages/{conv.id}", headers=auth(giver)).json()["messages"]
    assert all(m["read_at"] is not None for m in after)
    assert [c for c in client.get("/api/messages/conversations", headers=auth(rec)).json() if c["id"] == conv.id][0]["unread_count"] == 0


def test_message_validation_and_rate_limit(client, db, revealed):
    from app.core.config import settings
    from app.core.ratelimit import reset_limits
    giver = revealed[1]
    conv = conv_of(db, giver)
    assert client.post(f"/api/messages/{conv.id}", json={"message": "   "}, headers=auth(giver)).status_code == 422
    assert client.post(f"/api/messages/{conv.id}", json={"message": "x" * 1001}, headers=auth(giver)).status_code == 422
    settings.rate_limit_enabled = True
    reset_limits()
    try:
        codes = [client.post(f"/api/messages/{conv.id}", json={"message": f"m{i}"}, headers=auth(giver)).status_code for i in range(25)]
    finally:
        settings.rate_limit_enabled = False
    assert codes.count(201) == 20 and 429 in codes


def test_reporting_and_moderation_flow(client, db, revealed, admin):
    giver = next(u for u in revealed if u.id != admin.id)
    rec = recipient_of(db, giver)
    conv = conv_of(db, giver)
    mid = client.post(f"/api/messages/{conv.id}", json={"message": "rude text"}, headers=auth(giver)).json()["id"]
    assert client.post("/api/messages/report", json={"message_id": mid, "reason": "Rude"}, headers=auth(giver)).status_code == 422   # own message
    assert client.post("/api/messages/report", json={"message_id": mid, "reason": "Rude"}, headers=auth(rec)).status_code == 201
    assert client.post("/api/messages/report", json={"message_id": mid, "reason": "Rude"}, headers=auth(rec)).status_code == 409
    outsider = next(u for u in revealed if u.id not in (giver.id, rec.id) and u.id != admin.id)
    assert client.post("/api/messages/report", json={"message_id": mid, "reason": "Spy"}, headers=auth(outsider)).status_code == 404

    reports = client.get("/api/admin/reports", headers=auth(admin)).json()["items"]
    assert len(reports) == 1 and reports[0]["message"] == "rude text"
    assert giver.full_name not in str(reports) and giver.email not in str(reports)   # no identity by default

    rid = reports[0]["id"]
    assert client.post(f"/api/admin/reports/{rid}/disclose", json={"justification": "short"}, headers=auth(admin)).status_code == 422
    d = client.post(f"/api/admin/reports/{rid}/disclose", json={"justification": "Harassment investigation per policy"}, headers=auth(admin))
    assert d.json()["sender_name"] == giver.full_name
    assert client.put(f"/api/admin/reports/{rid}", json={"action": "WARN_SENDER", "note": "Warned"}, headers=auth(admin)).status_code == 200
    assert client.put(f"/api/admin/reports/{rid}", json={"action": "DISMISS"}, headers=auth(admin)).status_code == 409
    assert client.get(f"/api/messages/{conv.id}", headers=auth(rec)).json()["messages"][0]["removed"] is True
    actions = {l["action"] for l in client.get("/api/admin/audit-logs?action=moderation", headers=auth(admin)).json()["items"]}
    assert actions == {"moderation.disclose_sender", "moderation.warn_sender"}


def test_admin_has_no_endpoint_to_read_conversations(client, db, revealed, admin):
    conv = conv_of(db, revealed[1])
    other = revealed[1]
    # an admin who is not in the pair gets the same 404 as any outsider
    if admin.id not in (other.id, recipient_of(db, other).id):
        assert client.get(f"/api/messages/{conv.id}", headers=auth(admin)).status_code == 404


# ------------------------------------------------------------------ websocket
def ws_auth(ws, user):
    ws.send_json({"type": "auth", "token": token_for(user)})
    return ws.receive_json()


def test_websocket_rejects_missing_or_bad_auth(client, db, revealed):
    conv = conv_of(db, revealed[1])
    with client.websocket_connect(f"/api/ws/chat/{conv.id}") as ws:
        ws.send_json({"type": "auth", "token": "garbage"})
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
        assert e.value.code == 4401
    with client.websocket_connect(f"/api/ws/chat/{conv.id}") as ws:
        ws.send_json({"type": "message", "message": "no auth first"})
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()


def test_websocket_rejects_non_participants_and_unknown_conversations(client, db, revealed):
    giver = revealed[1]
    conv = conv_of(db, giver)
    rec = recipient_of(db, giver)
    outsider = next(u for u in revealed if u.id not in (giver.id, rec.id))
    with client.websocket_connect(f"/api/ws/chat/{conv.id}") as ws:
        ws.send_json({"type": "auth", "token": token_for(outsider)})
        with pytest.raises(WebSocketDisconnect) as e:
            ws.receive_json()
        assert e.value.code == 4403
    with client.websocket_connect("/api/ws/chat/99999") as ws:
        ws.send_json({"type": "auth", "token": token_for(giver)})
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()


def test_websocket_rejected_before_reveal(client, db, locked):
    from app.models import Event
    giver = locked[1]
    conv = conv_of(db, giver)
    with client.websocket_connect(f"/api/ws/chat/{conv.id}") as ws:
        ws.send_json({"type": "auth", "token": token_for(giver)})
        with pytest.raises(WebSocketDisconnect):
            ws.receive_json()


def test_websocket_rejects_foreign_origin(client, db, revealed):
    conv = conv_of(db, revealed[1])
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect(f"/api/ws/chat/{conv.id}", headers={"origin": "https://evil.example"}):
            pass


def test_websocket_realtime_delivery_is_anonymous(client, db, revealed):
    giver = revealed[1]
    rec = recipient_of(db, giver)
    conv = conv_of(db, giver)
    with client.websocket_connect(f"/api/ws/chat/{conv.id}") as g, client.websocket_connect(f"/api/ws/chat/{conv.id}") as r:
        assert ws_auth(g, giver) == {"type": "ready", "my_role": "santa"}
        assert ws_auth(r, rec) == {"type": "ready", "my_role": "recipient"}
        g.send_json({"type": "message", "message": "A little hint 🎁", "kind": "hint"})
        mine = g.receive_json()
        theirs = r.receive_json()
        assert mine["message"]["sender_label"] == "You" and mine["message"]["is_mine"]
        assert theirs["message"]["sender_label"] == "Secret Santa" and theirs["message"]["message"] == "A little hint 🎁"
        assert giver.full_name not in str(theirs) and "sender_user_id" not in str(theirs)
        # read receipt travels back to the sender
        r.send_json({"type": "read"})
        receipt = g.receive_json()
        assert receipt["type"] == "read" and receipt["message_ids"] == [theirs["message"]["id"]]
    assert db.scalar(select(Message).where(Message.id == theirs["message"]["id"])).read_at is not None


def test_websocket_invalid_frames_are_handled(client, db, revealed):
    giver = revealed[1]
    conv = conv_of(db, giver)
    with client.websocket_connect(f"/api/ws/chat/{conv.id}") as g:
        ws_auth(g, giver)
        g.send_json({"type": "message", "message": ""})
        assert g.receive_json()["code"] == "invalid_message"
        g.send_json({"type": "bogus"})
        assert g.receive_json()["code"] == "unknown_frame"
        g.send_json({"type": "ping"})
        assert g.receive_json() == {"type": "pong"}


def test_websocket_cut_off_after_reassignment(client, db, revealed, admin):
    giver = next(u for u in revealed if u.id != admin.id)
    conv = conv_of(db, giver)
    with client.websocket_connect(f"/api/ws/chat/{conv.id}") as g:
        ws_auth(g, giver)
        victim = next(u for u in revealed if u.id not in (giver.id, admin.id))
        client.post("/api/admin/draw/reassign", json={"remove_user_ids": [victim.id], "dry_run": False, "confirm": True,
                    "reason": "Exceptional reassignment because a member left the club", "confirmation_text": "REASSIGN AFTER REVEAL"}, headers=auth(admin))
        g.send_json({"type": "message", "message": "still there?"})
        with pytest.raises(WebSocketDisconnect) as e:
            g.receive_json()
        assert e.value.code == 4403
    assert client.get(f"/api/messages/{conv.id}", headers=auth(giver)).status_code == 404

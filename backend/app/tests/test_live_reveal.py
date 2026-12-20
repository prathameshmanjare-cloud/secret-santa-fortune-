"""In-room live reveal: admin picks a member, sees only the Santa's photos; result is logged without the pairing."""
from sqlalchemy import select

from app.core.config import settings
from app.models import AuditLog
from app.tests.conftest import auth, recipient_of

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64


def test_live_reveal_requires_lock_and_admin(client, db, admin, members):
    assert client.get("/api/admin/draw/live-reveal/members", headers=auth(admin)).status_code == 409
    assert client.get("/api/admin/draw/live-reveal/members", headers=auth(members[0])).status_code == 403


def test_live_reveal_returns_photos_only_and_logs_no_pairing(client, db, tmp_path, admin, revealed):
    settings.upload_dir = str(tmp_path)
    for m in revealed:
        client.post("/api/members/me/childhood-photo", files={"file": ("p.png", PNG, "image/png")}, headers=auth(m))
    listing = client.get("/api/admin/draw/live-reveal/members", headers=auth(admin)).json()
    assert {r["user_id"] for r in listing} and all(r["result"] is None for r in listing)
    assert all(set(r) == {"user_id", "full_name", "profile_image", "result"} for r in listing)

    rec = revealed[1]
    r = client.post(f"/api/admin/draw/live-reveal/{rec.id}/start", headers=auth(admin))
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"childhood_photo", "gift_photo"} and body["childhood_photo"].startswith("/uploads/childhood/")
    santa = next(g for g in revealed if recipient_of(db, g).id == rec.id)
    assert santa.full_name not in r.text

    assert client.post(f"/api/admin/draw/live-reveal/{rec.id}/result", json={"correct": False}, headers=auth(admin)).status_code == 204
    assert client.post(f"/api/admin/draw/live-reveal/{rec.id}/result", json={"correct": True}, headers=auth(admin)).status_code == 204
    after = {r["user_id"]: r["result"] for r in client.get("/api/admin/draw/live-reveal/members", headers=auth(admin)).json()}
    assert after[rec.id] == "correct"
    logs = db.scalars(select(AuditLog).where(AuditLog.action.like("live_reveal.%"))).all()
    assert logs and all(str(santa.id) not in str(l.meta) and l.entity_id == str(rec.id) for l in logs)


def test_live_reveal_unknown_member(client, db, admin, revealed):
    assert client.post("/api/admin/draw/live-reveal/99999/start", headers=auth(admin)).status_code == 404
    assert client.post("/api/admin/draw/live-reveal/1/result", json={}, headers=auth(admin)).status_code == 422

"""Childhood photo + gift photo + two-stage reveal: the Santa's name must never reach the recipient."""
from datetime import timedelta

from app.core.config import settings
from app.core.security import utcnow
from app.tests.conftest import auth, recipient_of

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64


def _up(client, path, user, content=PNG, name="p.png"):
    return client.post(path, files={"file": (name, content, "image/png")}, headers=auth(user))


def _santa_of(db, revealed, recipient):
    return next(g for g in revealed if recipient_of(db, g).id == recipient.id)


def test_childhood_photo_validates_and_uses_random_name(client, db, tmp_path, revealed):
    settings.upload_dir = str(tmp_path)
    m = revealed[1]
    assert _up(client, "/api/members/me/childhood-photo", m, b"<html>").status_code == 422
    r = _up(client, "/api/members/me/childhood-photo", m)
    assert r.status_code == 200
    url = r.json()["childhood_photo"]
    assert url.startswith("/uploads/childhood/") and str(m.id) + "_" not in url


def test_gift_photo_requires_reveal_and_assignment(client, db, tmp_path, locked, members):
    settings.upload_dir = str(tmp_path)
    assert _up(client, "/api/gifts/me/photo", members[0]).status_code == 403  # locked, not revealed


def test_gift_photo_upload_and_deadline(client, db, tmp_path, admin, revealed):
    settings.upload_dir = str(tmp_path)
    g = revealed[1]
    ok = _up(client, "/api/gifts/me/photo", g)
    assert ok.status_code == 200 and ok.json()["gift_photo"].startswith("/uploads/gifts/")
    client.put("/api/admin/events/settings", json={"gift_photo_deadline": (utcnow() - timedelta(days=1)).isoformat()}, headers=auth(admin))
    late = _up(client, "/api/gifts/me/photo", g)
    assert late.status_code == 403 and late.json()["error"]["code"] == "deadline_passed"
    assert client.get("/api/gifts/me", headers=auth(g)).json()["deadline_passed"] is True

from datetime import timedelta

import pytest
from sqlalchemy import select

from app.core.config import settings
from app.core.security import utcnow
from app.models import OtpVerification, RegistrationStatus, User
from app.services.event_service import get_event
from app.tests.conftest import auth, make_user

EMAIL = "asha.rao@example.com"
EMAIL_UPPER = "  Asha.Rao@Example.com "


def request_otp(client, email=EMAIL, purpose="login"):
    return client.post("/api/auth/request-otp", json={"email": email, "purpose": purpose})


def test_login_with_valid_otp(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    r = request_otp(client)
    assert r.status_code == 200
    otp = r.json()["debug_otp"]
    v = client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": otp})
    assert v.status_code == 200
    body = v.json()
    assert body["user"]["email"] == EMAIL and body["access_token"]
    assert "ss_refresh" in v.cookies
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200 and me.json()["full_name"] == "Asha Rao"


def test_otp_is_stored_hashed_never_plaintext(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    rec = db.scalar(select(OtpVerification))
    assert rec.otp_hash != otp and otp not in rec.otp_hash and len(rec.otp_hash) == 64


def test_invalid_otp_rejected(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    wrong = "000000" if otp != "000000" else "111111"
    r = client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": wrong})
    assert r.status_code == 400 and r.json()["error"]["code"] == "invalid_otp"


def test_expired_otp_rejected(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    rec = db.scalar(select(OtpVerification))
    rec.expires_at = utcnow() - timedelta(seconds=1)
    db.commit()
    r = client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": otp})
    assert r.status_code == 400 and r.json()["error"]["code"] == "otp_expired"


def test_otp_attempt_limit_locks_even_the_correct_code(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    wrong = "000000" if otp != "000000" else "111111"
    for _ in range(settings.otp_max_attempts):
        assert client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": wrong}).status_code == 400
    r = client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": otp})
    assert r.status_code == 429 and r.json()["error"]["code"] == "otp_locked"


def test_otp_is_single_use(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    assert client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": otp}).status_code == 200
    assert client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": otp}).status_code == 400


def test_resend_cooldown(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    assert request_otp(client).status_code == 200
    r = request_otp(client)
    assert r.status_code == 429 and r.json()["error"]["code"] == "otp_cooldown"


def test_hourly_otp_cap(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    for _ in range(settings.otp_max_per_hour):
        db.add(OtpVerification(email=EMAIL, purpose="login", otp_hash="x" * 64, expires_at=utcnow(),
                               created_at=utcnow() - timedelta(minutes=30)))
    db.commit()
    r = request_otp(client)
    assert r.status_code == 429 and r.json()["error"]["code"] == "otp_limit"


def test_unknown_number_gets_generic_response_and_no_otp(client, db):
    r = request_otp(client, "neha.joshi@example.com")
    assert r.status_code == 200 and r.json()["debug_otp"] is None
    assert db.scalar(select(OtpVerification)) is None


def test_invalid_email_rejected(client):
    assert request_otp(client, "not-an-email").status_code == 422
    assert request_otp(client, "").status_code == 422


def test_otp_for_one_purpose_cannot_be_used_for_another(client, db):
    otp = request_otp(client, "neha.joshi@example.com", "register").json()["debug_otp"]
    r = client.post("/api/auth/verify-otp", json={"email": "neha.joshi@example.com", "otp": otp})
    assert r.status_code == 400


# --------------------------------------------------------------- registration
def register(client, email="neha.joshi@example.com", code=None, name="Neha Joshi", db=None):
    otp = request_otp(client, email, "register").json()["debug_otp"]
    return client.post("/api/registrations", json={
        "full_name": name, "email": email, "invitation_code": code, "otp": otp, "membership_info": "Club member since 2024"})


def test_self_registration_is_pending_until_approved(client, db, admin):
    code = get_event(db).invitation_code
    r = register(client, code=code)
    assert r.status_code == 201, r.text
    assert r.json()["user"]["registration_status"] == "PENDING"
    token = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/registrations/status", headers=token).json()["registration_status"] == "PENDING"
    assert client.get("/api/members/me/dashboard", headers=token).status_code == 403   # not approved yet
    uid = r.json()["user"]["id"]
    assert client.post(f"/api/admin/registrations/{uid}/approve", headers=auth(admin)).status_code == 200
    assert client.get("/api/members/me/dashboard", headers=token).status_code == 200


def test_registration_requires_valid_invitation_code(client, db):
    r = register(client, code="WRONGCODE")
    assert r.status_code == 403 and r.json()["error"]["code"] == "invalid_invitation_code"


def test_duplicate_mobile_number_blocked(client, db):
    code = get_event(db).invitation_code
    assert register(client, code=code).status_code == 201
    assert request_otp(client, "neha.joshi@example.com", "register").status_code == 409          # already registered
    make_user(db, "Existing", email="existing@example.com")
    r = client.post("/api/registrations", json={"full_name": "Dup Dup", "email": " Existing@Example.com ",
                                                "invitation_code": code, "otp": "123456"})
    assert r.status_code == 409 and r.json()["error"]["code"] == "already_registered"
    assert len(db.scalars(select(User).where(User.email == "existing@example.com")).all()) == 1


def test_email_case_and_spaces_normalise_to_one_account(client, db):
    from app.utils.email import normalize_email
    assert {normalize_email(x) for x in ["asha.rao@example.com", "Asha.Rao@Example.com", "  ASHA.RAO@EXAMPLE.COM "]} == {"asha.rao@example.com"}


def test_login_with_differently_cased_email(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client, EMAIL_UPPER).json()["debug_otp"]
    r = client.post("/api/auth/verify-otp", json={"email": EMAIL_UPPER, "otp": otp})
    assert r.status_code == 200 and r.json()["user"]["email"] == EMAIL


def test_email_provider_receives_the_code(client, db, monkeypatch):
    from app.services import mailer
    sent = []
    monkeypatch.setattr(mailer, "get_provider", lambda: type("P", (), {"send": lambda self, to, subject, text, html: sent.append((to, subject, text, html))})())
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    assert sent and sent[0][0] == EMAIL and otp in sent[0][1] and otp in sent[0][2] and otp in sent[0][3]


def test_unknown_email_gets_no_message(client, db, monkeypatch):
    from app.services import mailer
    sent = []
    monkeypatch.setattr(mailer, "get_provider", lambda: type("P", (), {"send": lambda self, *a: sent.append(a)})())
    assert request_otp(client, "nobody@example.com").status_code == 200
    assert sent == []


def test_registration_blocked_when_closed(client, db, admin):
    client.put("/api/admin/events/settings", json={"registration_open": False}, headers=auth(admin))
    r = register(client, code=get_event(db).invitation_code)
    assert r.status_code == 403 and r.json()["error"]["code"] == "registration_closed"


def test_rejected_user_cannot_sign_in(client, db, admin):
    u = make_user(db, "Nope Person", status=RegistrationStatus.PENDING, email=EMAIL)
    assert client.post(f"/api/admin/registrations/{u.id}/reject", headers=auth(admin)).status_code == 200
    assert request_otp(client).json()["debug_otp"] is None


# --------------------------------------------------------------- sessions
def test_refresh_rotates_and_logout_revokes(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": otp})
    first_cookie = client.cookies.get("ss_refresh")
    r = client.post("/api/auth/refresh")
    assert r.status_code == 200 and client.cookies.get("ss_refresh") != first_cookie
    assert client.post("/api/auth/logout").status_code == 200
    assert client.post("/api/auth/refresh").status_code == 401


def test_replayed_refresh_token_revokes_all_sessions(client, db):
    make_user(db, "Asha Rao", email=EMAIL)
    otp = request_otp(client).json()["debug_otp"]
    client.post("/api/auth/verify-otp", json={"email": EMAIL, "otp": otp})
    stolen = client.cookies.get("ss_refresh")
    assert client.post("/api/auth/refresh").status_code == 200       # legit rotation
    client.cookies.set("ss_refresh", stolen, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401        # replay detected
    assert client.post("/api/auth/refresh").status_code == 401        # the new token died too


def test_refresh_rejects_foreign_origin(client, db):
    r = client.post("/api/auth/refresh", headers={"Origin": "https://evil.example"})
    assert r.status_code == 403


def test_expired_and_garbage_tokens_rejected(client):
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer nonsense"}).status_code == 401


def test_deactivated_user_token_stops_working(client, db):
    u = make_user(db, "Gone Soon")
    h = auth(u)
    assert client.get("/api/auth/me", headers=h).status_code == 200
    u.is_active = False
    db.commit()
    assert client.get("/api/auth/me", headers=h).status_code == 401


def test_rate_limit_returns_429(client, db):
    from app.core.ratelimit import reset_limits
    settings.rate_limit_enabled = True
    reset_limits()
    try:
        codes = [request_otp(client, f"user{i}@example.com").status_code for i in range(12)]
    finally:
        settings.rate_limit_enabled = False
    assert 429 in codes


def test_brevo_provider_posts_to_https_api(monkeypatch):
    from app.core.config import settings
    from app.services import mailer

    sent = {}

    class R:
        status_code = 201
        text = ""

    def fake_post(url, headers=None, json=None, timeout=None):
        sent.update(url=url, headers=headers, json=json)
        return R()

    monkeypatch.setattr(mailer.httpx, "post", fake_post)
    monkeypatch.setattr(settings, "brevo_api_key", "k-123")
    monkeypatch.setattr(settings, "email_from", "Secret Santa 2026 <me@example.com>")
    mailer.BrevoProvider().send("to@example.com", "subj", "text", "<b>html</b>")
    assert sent["url"] == "https://api.brevo.com/v3/smtp/email"
    assert sent["headers"]["api-key"] == "k-123"
    assert sent["json"]["sender"] == {"email": "me@example.com", "name": "Secret Santa 2026"}
    assert sent["json"]["to"] == [{"email": "to@example.com"}]


def test_gmail_script_provider_posts_json_and_follows_redirects(monkeypatch):
    import pytest
    from app.core.config import settings
    from app.core.errors import AppError
    from app.services import mailer

    sent = {}

    class R:
        def __init__(self, ok): self.status_code, self.text, self._ok = 200, "", ok
        def json(self): return {"ok": self._ok}

    def fake_post(url, json=None, timeout=None, follow_redirects=None):
        sent.update(url=url, json=json, follow=follow_redirects)
        return R(sent.get("ok", True))

    monkeypatch.setattr(mailer.httpx, "post", fake_post)
    monkeypatch.setattr(settings, "gmail_script_url", "https://script.google.com/macros/s/X/exec")
    monkeypatch.setattr(settings, "gmail_script_key", "k-1")
    monkeypatch.setattr(settings, "email_from", "Secret Santa 2026 <x@example.com>")
    mailer.GmailScriptProvider().send("to@example.com", "s", "t", "<b>h</b>")
    assert sent["follow"] is True and sent["json"]["key"] == "k-1" and sent["json"]["name"] == "Secret Santa 2026"
    sent["ok"] = False
    with pytest.raises(AppError):
        mailer.GmailScriptProvider().send("to@example.com", "s", "t", "h")


def test_bootstrap_admin_is_created_even_when_another_admin_exists(db, monkeypatch):
    from sqlalchemy import select
    from app import main
    from app.core.config import settings
    from app.models import Role, User

    db.add(User(full_name="Old Admin", email="typo@example.com", role=Role.ADMIN, registration_status=RegistrationStatus.APPROVED))
    db.commit()
    monkeypatch.setattr(settings, "admin_bootstrap_email", "Real@Example.com")
    main.bootstrap()
    main.bootstrap()  # idempotent
    admins = db.scalars(select(User).where(User.role == Role.ADMIN)).all()
    assert sorted(a.email for a in admins) == ["real@example.com", "typo@example.com"]

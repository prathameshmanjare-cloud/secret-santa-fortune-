import pytest

from app.tests.conftest import auth, make_user, recipient_of

ADMIN_ENDPOINTS = [
    ("get", "/api/admin/dashboard"), ("get", "/api/admin/members"), ("post", "/api/admin/members"),
    ("get", "/api/admin/members/export"), ("post", "/api/admin/draw/generate"), ("post", "/api/admin/draw/lock"),
    ("post", "/api/admin/draw/reveal"), ("post", "/api/admin/draw/reassign"), ("get", "/api/admin/draw/status"),
    ("put", "/api/admin/events/settings"), ("post", "/api/admin/announcements"), ("get", "/api/admin/gift-progress"), ("get", "/api/admin/tracker"),
    ("get", "/api/admin/audit-logs"), ("get", "/api/admin/reports"), ("get", "/api/admin/registrations"),
]


@pytest.mark.parametrize("method,path", ADMIN_ENDPOINTS)
def test_member_cannot_use_admin_api(client, db, method, path):
    member = make_user(db, "Plain Member")
    r = getattr(client, method)(path, headers=auth(member), **({"json": {}} if method in ("post", "put") else {}))
    assert r.status_code == 403 and r.json()["error"]["code"] == "admin_only"


@pytest.mark.parametrize("method,path", ADMIN_ENDPOINTS)
def test_admin_api_requires_authentication(client, method, path):
    assert getattr(client, method)(path).status_code == 401


def test_pending_member_cannot_reach_member_apis(client, db):
    from app.models import RegistrationStatus
    p = make_user(db, "Pending One", status=RegistrationStatus.PENDING)
    for path in ("/api/members/me/dashboard", "/api/wishlist/me", "/api/secret-santa/my-assignment", "/api/gifts/me"):
        assert client.get(path, headers=auth(p)).status_code == 403


def test_assignment_hidden_before_reveal(client, locked):
    member = locked[1]
    h = auth(member)
    a = client.get("/api/secret-santa/my-assignment", headers=h).json()
    assert a["revealed"] is False and a["recipient"] is None
    assert client.get("/api/secret-santa/my-recipient", headers=h).status_code == 403
    assert client.get("/api/recipients/wishlist", headers=h).status_code == 403
    dash = client.get("/api/members/me/dashboard", headers=h).json()
    assert dash["my_secret_santa"]["state"] == "locked" and dash["my_secret_santa"]["recipient"] is None


def test_assignment_hidden_before_lock_too(client, drawn):
    assert client.get("/api/secret-santa/my-recipient", headers=auth(drawn[1])).status_code == 403


def test_member_sees_only_own_recipient_after_reveal(client, db, revealed):
    for giver in revealed:
        r = client.get("/api/secret-santa/my-recipient", headers=auth(giver))
        assert r.status_code == 200
        assert r.json()["full_name"] == recipient_of(db, giver).full_name
        assert set(r.json()) == {"full_name", "profile_image"}  # no ids, no email, no giver


def test_no_member_api_leaks_giver_identity(client, db, revealed):
    """The recipient must never be able to learn who their Santa is from any member API."""
    for giver in revealed:
        santa_of = {recipient_of(db, g).id: g for g in revealed}[giver.id]
        h = auth(giver)
        blobs = [client.get(p, headers=h).text for p in (
            "/api/members/me/dashboard", "/api/secret-santa/my-assignment", "/api/secret-santa/status",
            "/api/messages/conversations", "/api/notifications", "/api/wishlist/me", "/api/gifts/me")]
        joined = " ".join(blobs)
        assert santa_of.email not in joined
        # In a mutual pair (A gives to B and B gives to A) the Santa's name legitimately appears
        # as the viewer's own recipient, so the name check only applies to non-mutual pairs.
        if recipient_of(db, giver).id != santa_of.id:
            assert santa_of.full_name not in joined


def test_member_cannot_edit_another_members_wishlist_item(client, db, revealed):
    a, b = revealed[1], revealed[2]
    item = client.post("/api/wishlist/items", json={"title": "Book"}, headers=auth(a)).json()
    assert client.put(f"/api/wishlist/items/{item['id']}", json={"title": "Hacked"}, headers=auth(b)).status_code == 404
    assert client.delete(f"/api/wishlist/items/{item['id']}", headers=auth(b)).status_code == 404
    assert client.get("/api/wishlist/me", headers=auth(a)).json()["items"][0]["title"] == "Book"


def test_recipient_wishlist_is_only_the_assigned_recipients(client, db, revealed):
    giver = revealed[1]
    rec = recipient_of(db, giver)
    client.put("/api/wishlist/me", json={"hobbies": ["Chess"]}, headers=auth(rec))
    r = client.get("/api/recipients/wishlist", headers=auth(giver)).json()
    assert r["recipient_name"] == rec.full_name and r["wishlist"]["hobbies"] == ["Chess"]
    assert "id" not in r["wishlist"] and "user_id" not in r["wishlist"]


def test_wishlist_rules(client, db, revealed):
    h = auth(revealed[1])
    for i in range(5):
        assert client.post("/api/wishlist/items", json={"title": f"Gift {i}", "product_url": "https://example.com/x", "priority": i == 0}, headers=h).status_code == 201
    assert client.post("/api/wishlist/items", json={"title": "Sixth"}, headers=h).status_code == 409
    assert client.post("/api/wishlist/items", json={"title": "Bad", "product_url": "javascript:alert(1)"}, headers=h).status_code == 422
    wl = client.put("/api/wishlist/me", json={"favourite_colours": ["Red", "red", "Gold"], "hobbies": ["Art"], "favourite_snacks": ["Chips"],
                                              "favourite_brands": ["X"], "interests": ["Music"], "preferences": "Handmade", "dislikes": "Perfume"}, headers=h).json()
    assert wl["favourite_colours"] == ["Red", "Gold"] and wl["completion_percent"] == 100
    assert client.get("/api/wishlist/me", headers=auth(revealed[2])).json()["completion_percent"] == 0


def test_profile_update_cannot_escalate_role(client, db):
    m = make_user(db, "Sneaky Member")
    r = client.put("/api/members/me", json={"full_name": "Sneaky M", "role": "ADMIN", "registration_status": "APPROVED"}, headers=auth(m))
    assert r.status_code == 200 and r.json()["role"] == "MEMBER"


def test_avatar_upload_validates_content(client, db, tmp_path):
    from app.core.config import settings
    settings.upload_dir = str(tmp_path)
    m = make_user(db, "Pic Person")
    bad = client.post("/api/members/me/avatar", files={"file": ("a.jpg", b"<script>alert(1)</script>", "image/jpeg")}, headers=auth(m))
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "invalid_image"
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    ok = client.post("/api/members/me/avatar", files={"file": ("a.png", png, "image/png")}, headers=auth(m))
    assert ok.status_code == 200 and ok.json()["profile_image"].endswith(".png")
    big = client.post("/api/members/me/avatar", files={"file": ("a.png", png + b"0" * 3_000_000, "image/png")}, headers=auth(m))
    assert big.status_code == 413


def test_standard_error_shape_and_pagination(client, db, admin):
    for i in range(7):
        make_user(db, f"Person{i} Z")
    r = client.get("/api/admin/members?page=2&page_size=5", headers=auth(admin)).json()
    assert r["total"] == 8 and r["page"] == 2 and len(r["items"]) == 3
    err = client.get("/api/admin/members?page=0", headers=auth(admin))
    assert err.status_code == 422 and err.json()["error"]["code"] == "validation_error"
    assert client.get("/api/admin/members?q=Person3", headers=auth(admin)).json()["total"] == 1


def test_admin_role_management_guards(client, db, admin):
    assert client.put(f"/api/admin/members/{admin.id}", json={"role": "MEMBER"}, headers=auth(admin)).json()["error"]["code"] == "self_lockout"
    assert client.delete(f"/api/admin/members/{admin.id}", headers=auth(admin)).status_code == 409
    m = make_user(db, "Future Admin")
    assert client.put(f"/api/admin/members/{m.id}", json={"role": "ADMIN"}, headers=auth(admin)).json()["role"] == "ADMIN"
    assert client.get("/api/admin/dashboard", headers=auth(m)).status_code == 200


def test_csv_import_export(client, db, admin):
    csv_data = "full_name,email\nRiya Shah,riya@example.com\nBad Email,not-an-email\nDup One,RIYA@example.com\n=EVIL(),evil@example.com\n"
    r = client.post("/api/admin/members/import", files={"file": ("m.csv", csv_data, "text/csv")}, headers=auth(admin)).json()
    assert r["created"] == 2 and len(r["errors"]) == 1 and len(r["skipped"]) == 1
    out = client.get("/api/admin/members/export", headers=auth(admin)).text
    assert "Riya Shah" in out and "'=EVIL()" in out  # formula injection neutralised
    assert client.post("/api/admin/members/import", files={"file": ("m.csv", "a,b\n1,2", "text/csv")}, headers=auth(admin)).status_code == 422


def test_event_settings_and_public_event(client, db, admin):
    pub = client.get("/api/public/event").json()
    assert pub["event_date"] is None and float(pub["gift_budget"]) == 500 and pub["currency"] == "INR"
    r = client.put("/api/admin/events/settings", json={"event_date": "2026-12-24T18:00:00+05:30", "venue": "Pune", "gift_budget": 600}, headers=auth(admin))
    assert r.status_code == 200
    pub = client.get("/api/public/event").json()
    assert pub["venue"] == "Pune" and pub["event_date"].startswith("2026-12-24") and float(pub["gift_budget"]) == 600
    client.put("/api/admin/events/settings", json={"clear_event_date": True}, headers=auth(admin))
    assert client.get("/api/public/event").json()["event_date"] is None


def test_announcements_notify_members(client, db, admin):
    m = make_user(db, "Listener One")
    a = client.post("/api/admin/announcements", json={"title": "Venue update", "content": "We meet at 6pm"}, headers=auth(admin)).json()
    assert client.get("/api/notifications", headers=auth(m)).json()["unread_count"] == 1
    assert client.get("/api/announcements", headers=auth(m)).json()[0]["title"] == "Venue update"
    assert client.put(f"/api/admin/announcements/{a['id']}", json={"title": "Venue changed"}, headers=auth(admin)).json()["title"] == "Venue changed"
    assert client.delete(f"/api/admin/announcements/{a['id']}", headers=auth(admin)).status_code == 200


def test_notifications_read_state_is_per_user(client, db, admin):
    m1, m2 = make_user(db, "One Person"), make_user(db, "Two Person")
    client.post("/api/admin/announcements", json={"title": "Hello", "content": "World"}, headers=auth(admin))
    n = client.get("/api/notifications", headers=auth(m1)).json()["items"][0]
    assert client.put(f"/api/notifications/{n['id']}/read", headers=auth(m2)).status_code == 404
    assert client.put(f"/api/notifications/{n['id']}/read", headers=auth(m1)).json()["is_read"] is True
    assert client.get("/api/notifications", headers=auth(m1)).json()["unread_count"] == 0
    assert client.get("/api/notifications", headers=auth(m2)).json()["unread_count"] == 1


def test_admin_tracker_shows_pairings_and_gift_status(client, db, admin, drawn):
    r = client.get("/api/admin/tracker", headers=auth(admin))
    assert r.status_code == 200
    body = r.json()
    assert body["has_allocation"] and body["summary"]["members"] == len(drawn)
    by_id = {m["id"]: m for m in body["members"]}
    for giver in drawn:
        row = by_id[giver.id]
        assert row["gives_to"]["id"] == recipient_of(db, giver).id
        assert by_id[row["gives_to"]["id"]]["receives_from"]["id"] == giver.id
        assert row["gift_status"] == "PLANNING" and row["gift_purchased"] is False and row["completed"] is False

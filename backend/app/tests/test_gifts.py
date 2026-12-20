from app.tests.conftest import auth, recipient_of


def test_gift_tracker_closed_before_reveal(client, locked):
    assert client.put("/api/gifts/me", json={"status": "PURCHASED"}, headers=auth(locked[1])).status_code == 403


def test_member_updates_own_status_with_history_and_progress(client, revealed):
    h = auth(revealed[1])
    assert client.get("/api/gifts/me", headers=h).json()["status"] == "PLANNING"
    steps = [("PLANNING", 0), ("PURCHASED", 33), ("WRAPPED", 67), ("DELIVERED", 100)]
    for status, pct in steps:
        r = client.put("/api/gifts/me", json={"status": status, "notes": f"now {status}"}, headers=h).json()
        assert r["status"] == status and r["progress_percent"] == pct and r["updated_at"]
    final = client.get("/api/gifts/me", headers=h).json()
    assert [x["status"] for x in final["history"]] == ["DELIVERED", "WRAPPED", "PURCHASED", "PLANNING"]
    assert final["notes"] == "now DELIVERED"
    assert client.put("/api/gifts/me", json={"status": "SHIPPED"}, headers=h).status_code == 422


def test_members_cannot_touch_each_others_tracker(client, db, revealed):
    a, b = revealed[1], revealed[2]
    client.put("/api/gifts/me", json={"status": "WRAPPED"}, headers=auth(a))
    # there is no way to address another user's tracker; b's own tracker is unaffected
    assert client.get("/api/gifts/me", headers=auth(b)).json()["status"] == "PLANNING"
    client.put("/api/gifts/me", json={"status": "PURCHASED", "user_id": a.id}, headers=auth(b))
    assert client.get("/api/gifts/me", headers=auth(a)).json()["status"] == "WRAPPED"
    assert client.get("/api/gifts/me", headers=auth(b)).json()["status"] == "PURCHASED"
    assert client.put("/api/gifts/1", json={"status": "DELIVERED"}, headers=auth(b)).status_code in (404, 405)


def test_admin_sees_only_aggregates(client, db, revealed, admin):
    client.put("/api/gifts/me", json={"status": "PURCHASED"}, headers=auth(revealed[1]))
    client.put("/api/gifts/me", json={"status": "DELIVERED"}, headers=auth(revealed[2]))
    r = client.get("/api/admin/gift-progress", headers=auth(admin))
    d = r.json()
    assert d["total_givers"] == 5 and d["counts"] == {"PLANNING": 3, "PURCHASED": 1, "WRAPPED": 0, "DELIVERED": 1}
    assert d["delivered"] == 1 and d["purchased_or_later"] == 2
    for banned in ("name", "user", "recipient", "giver"):
        assert banned not in r.text.replace("total_givers", "")
    dash = client.get("/api/admin/dashboard", headers=auth(admin)).json()
    assert dash["gifts_purchased"] == 2 and dash["gifts_delivered"] == 1 and dash["eligible_participants"] == 5


def test_reveal_flow_for_member_dashboard(client, db, locked, admin):
    m = locked[1]
    assert client.get("/api/members/me/dashboard", headers=auth(m)).json()["my_secret_santa"]["state"] == "locked"
    client.post("/api/admin/draw/reveal", headers=auth(admin))
    d = client.get("/api/members/me/dashboard", headers=auth(m)).json()["my_secret_santa"]
    assert d["state"] == "revealed" and d["recipient"]["full_name"] == recipient_of(db, m).full_name and d["opened"] is False
    assert client.post("/api/secret-santa/open", headers=auth(m)).status_code == 204
    assert client.get("/api/secret-santa/my-assignment", headers=auth(m)).json()["opened"] is True
    notes = client.get("/api/notifications", headers=auth(m)).json()
    assert any(n["type"] == "reveal" for n in notes["items"])

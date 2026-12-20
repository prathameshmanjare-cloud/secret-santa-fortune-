import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import Assignment, Notification
from app.services import allocation
from app.tests.conftest import auth, make_user, recipient_of


# ---------------------------------------------------------------- pure algorithm
@pytest.mark.parametrize("n", [2, 3, 4, 5, 7, 10, 11, 25, 60])
def test_derangement_rules_hold_for_odd_and_even_counts(n):
    ids = list(range(100, 100 + n))
    for _ in range(200):
        m = allocation.generate_derangement(ids)
        assert set(m) == set(ids)                      # everyone gives exactly once
        assert sorted(m.values()) == sorted(ids)       # everyone receives exactly once, no duplicates
        assert all(g != r for g, r in m.items())       # nobody gets themselves
        assert allocation.is_valid(ids, m)


@pytest.mark.parametrize("n", [0, 1])
def test_minimum_two_participants(n):
    with pytest.raises(ValueError):
        allocation.generate_derangement(list(range(n)))


def test_two_participants_swap():
    assert allocation.generate_derangement([1, 2]) in ({1: 2, 2: 1},)


def test_validator_detects_violations():
    ids = [1, 2, 3]
    assert not allocation.is_valid(ids, {1: 1, 2: 3, 3: 2})       # self
    assert not allocation.is_valid(ids, {1: 2, 2: 2, 3: 1})       # duplicate recipient
    assert not allocation.is_valid(ids, {1: 2, 2: 3})             # missing giver
    assert allocation.is_valid(ids, {1: 2, 2: 3, 3: 1})


def test_output_is_actually_random():
    ids = list(range(8))
    seen = {tuple(sorted(allocation.generate_derangement(ids).items())) for _ in range(30)}
    assert len(seen) > 20


# ---------------------------------------------------------------- draw workflow (API + DB)
def test_generate_persists_valid_allocation(client, db, admin, members):
    r = client.post("/api/admin/draw/generate", headers=auth(admin))
    assert r.status_code == 200 and r.json()["participants"] == 5
    rows = db.scalars(select(Assignment).where(Assignment.is_active.is_(True))).all()
    assert len(rows) == 5
    assert all(a.giver_user_id != a.recipient_user_id for a in rows)
    assert len({a.giver_user_id for a in rows}) == 5 and len({a.recipient_user_id for a in rows}) == 5
    assert len({a.allocation_batch_id for a in rows}) == 1


@pytest.mark.parametrize("extra", [1, 2, 3, 4, 5, 8])  # 2..9 participants incl. admin: odd and even
def test_odd_and_even_via_api(client, db, admin, extra):
    for i in range(extra):
        make_user(db, f"Extra{i} X")
    r = client.post("/api/admin/draw/generate", headers=auth(admin))
    assert r.status_code == 200 and r.json()["participants"] == extra + 1
    rows = db.scalars(select(Assignment).where(Assignment.is_active.is_(True))).all()
    assert len(rows) == extra + 1
    assert all(a.giver_user_id != a.recipient_user_id for a in rows)
    assert len({a.recipient_user_id for a in rows}) == extra + 1


def test_cannot_generate_with_fewer_than_two(client, db, admin):
    r = client.post("/api/admin/draw/generate", headers=auth(admin))
    assert r.status_code == 422 and r.json()["error"]["code"] == "not_enough_participants"


def test_only_eligible_participants_are_drawn(client, db, admin):
    ok = make_user(db, "Ok Person")
    make_user(db, "Pending Person", status=__import__("app.models", fromlist=["x"]).RegistrationStatus.PENDING)
    make_user(db, "Opted Out", eligible=False)
    r = client.post("/api/admin/draw/generate", headers=auth(admin))
    assert r.status_code == 200 and r.json()["participants"] == 2


def test_database_rejects_duplicate_recipient_and_giver(db, drawn):
    a = db.scalars(select(Assignment).where(Assignment.is_active.is_(True))).all()
    ev = a[0].event_id
    db.add(Assignment(event_id=ev, giver_user_id=a[0].giver_user_id, recipient_user_id=a[1].giver_user_id, allocation_batch_id="x"))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()
    db.add(Assignment(event_id=ev, giver_user_id=999, recipient_user_id=a[0].recipient_user_id, allocation_batch_id="x"))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_database_rejects_self_assignment(db, admin):
    from app.services.event_service import get_event
    db.add(Assignment(event_id=get_event(db).id, giver_user_id=admin.id, recipient_user_id=admin.id, allocation_batch_id="x"))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_regenerate_requires_confirmation_and_keeps_history(client, db, drawn, admin):
    r = client.post("/api/admin/draw/generate", headers=auth(admin))
    assert r.status_code == 409 and r.json()["error"]["code"] == "draw_exists"
    r = client.post("/api/admin/draw/generate", json={"confirm_regenerate": True}, headers=auth(admin))
    assert r.status_code == 200
    assert db.scalars(select(Assignment).where(Assignment.is_active.is_(True))).all().__len__() == 5
    assert len(db.scalars(select(Assignment)).all()) == 10  # old batch preserved as history
    hist = client.get("/api/admin/draw/status", headers=auth(admin)).json()["history"]
    assert len(hist) == 2 and sum(h["active"] for h in hist) == 1


# ---------------------------------------------------------------- locking
def test_lock_requires_a_draw(client, admin, members):
    r = client.post("/api/admin/draw/lock", headers=auth(admin))
    assert r.status_code == 409 and r.json()["error"]["code"] == "no_allocation"


def test_locked_allocation_cannot_be_regenerated(client, locked, admin):
    r = client.post("/api/admin/draw/generate", json={"confirm_regenerate": True}, headers=auth(admin))
    assert r.status_code == 409 and r.json()["error"]["code"] == "allocation_locked"
    assert client.post("/api/admin/draw/lock", headers=auth(admin)).status_code == 409


def test_cannot_lock_a_stale_draw(client, db, drawn, admin):
    make_user(db, "Late Joiner")
    r = client.post("/api/admin/draw/lock", headers=auth(admin))
    assert r.status_code == 409 and r.json()["error"]["code"] == "allocation_invalid"


def test_cannot_deactivate_member_in_locked_draw_directly(client, locked, admin, members):
    r = client.delete(f"/api/admin/members/{members[0].id}", headers=auth(admin))
    assert r.status_code == 409 and r.json()["error"]["code"] == "in_locked_draw"


# ---------------------------------------------------------------- reveal
def test_reveal_requires_lock(client, drawn, admin):
    r = client.post("/api/admin/draw/reveal", headers=auth(admin))
    assert r.status_code == 409 and r.json()["error"]["code"] == "not_locked"


def test_reveal_notifies_every_giver_once(client, db, locked, admin):
    r = client.post("/api/admin/draw/reveal", headers=auth(admin))
    assert r.status_code == 200 and r.json()["notified"] == 5
    assert len(db.scalars(select(Notification).where(Notification.type == "reveal")).all()) == 5
    assert client.post("/api/admin/draw/reveal", headers=auth(admin)).status_code == 409


def test_draw_status_never_contains_pairings(client, revealed, admin):
    text = client.get("/api/admin/draw/status", headers=auth(admin)).text
    for banned in ("giver", "recipient_user_id", "giver_user_id"):
        assert banned not in text


# ---------------------------------------------------------------- reassignment
def test_reassign_requires_lock(client, drawn, admin, members):
    r = client.post("/api/admin/draw/reassign", json={"remove_user_ids": [members[0].id]}, headers=auth(admin))
    assert r.status_code == 409 and r.json()["error"]["code"] == "not_locked"


def test_reassign_dry_run_changes_nothing(client, db, locked, admin, members):
    before = {(a.giver_user_id, a.recipient_user_id) for a in db.scalars(select(Assignment))}
    r = client.post("/api/admin/draw/reassign", json={"remove_user_ids": [members[0].id], "dry_run": True}, headers=auth(admin))
    assert r.status_code == 200 and r.json()["participants_after"] == 4 and r.json()["everyone_gets_new_recipient"]
    assert {(a.giver_user_id, a.recipient_user_id) for a in db.scalars(select(Assignment))} == before


def test_reassign_needs_explicit_confirmation_and_reason(client, locked, admin, members):
    body = {"remove_user_ids": [members[0].id], "dry_run": False, "confirm": False, "reason": "Member left the club"}
    assert client.post("/api/admin/draw/reassign", json=body, headers=auth(admin)).status_code == 422
    body.update(confirm=True, reason="x")
    assert client.post("/api/admin/draw/reassign", json=body, headers=auth(admin)).json()["error"]["code"] == "reason_required"


def test_reassign_before_reveal_creates_valid_new_batch_and_keeps_history(client, db, locked, admin, members):
    removed = members[0]
    body = {"remove_user_ids": [removed.id], "dry_run": False, "confirm": True, "reason": "Member left the club"}
    r = client.post("/api/admin/draw/reassign", json=body, headers=auth(admin))
    assert r.status_code == 200, r.text
    active = db.scalars(select(Assignment).where(Assignment.is_active.is_(True))).all()
    ids = {a.giver_user_id for a in active}
    assert len(active) == 4 and removed.id not in ids and removed.id not in {a.recipient_user_id for a in active}
    assert all(a.giver_user_id != a.recipient_user_id for a in active)
    assert len(db.scalars(select(Assignment)).all()) == 9           # 5 archived + 4 new
    old = db.scalars(select(Assignment).where(Assignment.is_active.is_(False))).all()
    assert all(a.superseded_reason and "Member left" in a.superseded_reason for a in old)


def test_reassign_after_reveal_needs_exceptional_confirmation(client, db, revealed, admin, members):
    body = {"remove_user_ids": [members[0].id], "dry_run": False, "confirm": True, "reason": "Member left club"}
    r = client.post("/api/admin/draw/reassign", json=body, headers=auth(admin))
    assert r.status_code == 422 and r.json()["error"]["code"] == "reason_required"  # needs >= 20 chars
    body["reason"] = "Member left the club suddenly, approved by the board."
    r = client.post("/api/admin/draw/reassign", json=body, headers=auth(admin))
    assert r.json()["error"]["code"] == "confirmation_text_required"
    body["confirmation_text"] = "REASSIGN AFTER REVEAL"
    assert client.post("/api/admin/draw/reassign", json=body, headers=auth(admin)).status_code == 200
    assert len(db.scalars(select(Notification).where(Notification.type == "reassign")).all()) == 4


def test_reassign_is_audited_without_pairings(client, locked, admin, members):
    body = {"remove_user_ids": [members[0].id], "dry_run": False, "confirm": True, "reason": "Member left the club"}
    client.post("/api/admin/draw/reassign", json=body, headers=auth(admin))
    logs = client.get("/api/admin/audit-logs?action=draw", headers=auth(admin)).json()["items"]
    assert {l["action"] for l in logs} >= {"draw.generate", "draw.lock", "draw.reassign"}
    assert "recipient" not in str(logs)

import os

os.environ["ENVIRONMENT"] = "test"
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["RATE_LIMIT_ENABLED"] = "false"
# Tests must not depend on a developer's local .env
os.environ["ADMIN_BOOTSTRAP_EMAIL"] = ""
os.environ["EMAIL_PROVIDER"] = "console"
os.environ["CORS_ORIGINS"] = "http://localhost:5173"
os.environ["COOKIE_SECURE"] = "false"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core import db as dbmod
from app.core.config import settings
from app.core.ratelimit import reset_limits
from app.core.security import create_access_token
from app.models import Assignment, RegistrationStatus, Role, User
from app.services.event_service import ensure_participant, get_event

settings.rate_limit_enabled = False


@pytest.fixture()
def engine():
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    dbmod.Base.metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture()
def db(engine):
    factory = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    dbmod.SessionLocal = factory
    reset_limits()
    settings.rate_limit_enabled = False
    with factory() as session:
        yield session


@pytest.fixture()
def client(db):
    from app.main import app

    with TestClient(app, base_url="http://testserver") as c:
        yield c


_counter = {"n": 0}


def make_user(db, name="Member", role=Role.MEMBER, status=RegistrationStatus.APPROVED, email=None, eligible=True):
    _counter["n"] += 1
    email = email or f"member{_counter['n']}@example.com"
    user = User(full_name=name, email=email, role=role, registration_status=status)
    db.add(user)
    db.flush()
    part = ensure_participant(db, get_event(db), user, status)
    part.is_eligible = eligible
    db.commit()
    return user


def auth(user) -> dict:
    token, _ = create_access_token(user.id)
    return {"Authorization": f"Bearer {token}"}


def token_for(user) -> str:
    return create_access_token(user.id)[0]


@pytest.fixture()
def admin(db):
    return make_user(db, "Admin Anita", Role.ADMIN)


@pytest.fixture()
def members(db):
    return [make_user(db, f"Member{i} Surname") for i in range(4)]


def recipient_of(db, giver) -> User:
    """Test-only peek into the DB (no API exposes this)."""
    a = db.scalar(select(Assignment).where(Assignment.giver_user_id == giver.id, Assignment.is_active.is_(True)))
    return db.get(User, a.recipient_user_id)


@pytest.fixture()
def drawn(client, db, admin, members):
    r = client.post("/api/admin/draw/generate", headers=auth(admin))
    assert r.status_code == 200, r.text
    return [admin, *members]


@pytest.fixture()
def locked(client, drawn, admin):
    assert client.post("/api/admin/draw/lock", headers=auth(admin)).status_code == 200
    return drawn


@pytest.fixture()
def revealed(client, locked, admin):
    assert client.post("/api/admin/draw/reveal", headers=auth(admin)).status_code == 200
    return locked

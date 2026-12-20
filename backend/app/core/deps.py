from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.errors import AppError
from app.core.security import decode_access_token
from app.models import Event, RegistrationStatus, Role, User
from app.services.event_service import get_event

bearer = HTTPBearer(auto_error=False)


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if creds is None:
        raise AppError(401, "not_authenticated", "Please sign in to continue.")
    payload = decode_access_token(creds.credentials)
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise AppError(401, "invalid_token", "Your account is not active.")
    if user.registration_status == RegistrationStatus.REJECTED:
        raise AppError(403, "registration_rejected", "Your registration was not approved.")
    return user


def require_member(user: User = Depends(get_current_user)) -> User:
    """Approved, active participants (admins included)."""
    if user.registration_status != RegistrationStatus.APPROVED:
        raise AppError(403, "pending_approval", "Your registration is awaiting admin approval.")
    return user


def require_admin(user: User = Depends(require_member)) -> User:
    # Role is always read from the database, never from the token, so demotion is immediate.
    if user.role != Role.ADMIN:
        raise AppError(403, "admin_only", "Administrator access is required.")
    return user


def current_event(db: Session = Depends(get_db)) -> Event:
    return get_event(db)

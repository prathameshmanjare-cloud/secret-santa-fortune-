from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.auth import issue_session
from app.core.db import get_db
from app.core.deps import get_current_user
from app.core.errors import AppError
from app.core.ratelimit import rate_limit
from app.models import RegistrationStatus, User
from app.schemas.user import RegistrationIn, RegistrationStatusOut, TokenOut
from app.services import otp_service
from app.services.event_service import ensure_participant, get_event, registration_is_open
from app.utils.email import normalize_email
import hmac

router = APIRouter(prefix="/registrations", tags=["Registration"])

STATUS_MESSAGES = {
    RegistrationStatus.PENDING: "Your registration is awaiting approval from the club admin.",
    RegistrationStatus.APPROVED: "You're in! Your registration is approved.",
    RegistrationStatus.REJECTED: "Your registration was not approved. Please contact the club admin.",
}


@router.post("", response_model=TokenOut, status_code=201, dependencies=[rate_limit("register-ip", 10, 3600)])
def register(body: RegistrationIn, response: Response, db: Session = Depends(get_db)):
    event = get_event(db)
    if not registration_is_open(event):
        raise AppError(403, "registration_closed", "Registration is closed.")
    if not hmac.compare_digest(body.invitation_code.strip().upper(), event.invitation_code.upper()):
        raise AppError(403, "invalid_invitation_code", "That invitation code is not valid.")
    email = normalize_email(body.email)
    if db.scalar(select(User.id).where(User.email == email)):
        raise AppError(409, "already_registered", "This email is already registered. Please sign in.")
    otp_service.verify_otp(db, email, "register", body.otp)  # proves ownership of the address

    user = User(full_name=body.full_name, email=email, membership_info=body.membership_info,
                registration_status=RegistrationStatus.PENDING)
    db.add(user)
    db.flush()
    ensure_participant(db, event, user, RegistrationStatus.PENDING)
    return issue_session(db, user, response)  # commits


@router.get("/status", response_model=RegistrationStatusOut)
def registration_status(user: User = Depends(get_current_user)):
    return RegistrationStatusOut(registration_status=user.registration_status, message=STATUS_MESSAGES[user.registration_status])

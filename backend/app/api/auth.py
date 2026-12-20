from datetime import timedelta

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import get_current_user
from app.core.errors import AppError
from app.core.ratelimit import check, client_ip, rate_limit
from app.core.security import (
    as_utc, create_access_token, hash_refresh_token, new_refresh_token, utcnow,
)
from app.models import RefreshToken, RegistrationStatus, User
from app.schemas.common import Message
from app.schemas.user import OtpRequest, OtpRequestOut, OtpVerify, TokenOut, UserOut
from app.services import otp_service
from app.utils.email import normalize_email

router = APIRouter(prefix="/auth", tags=["Authentication"])
COOKIE = "ss_refresh"


def _check_origin(request: Request) -> None:
    """CSRF defence-in-depth for cookie-authenticated endpoints."""
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/") not in settings.cors_origin_list:
        raise AppError(403, "bad_origin", "Request origin is not allowed.")


def issue_session(db: Session, user: User, response: Response) -> TokenOut:
    access, ttl = create_access_token(user.id)
    raw, hashed = new_refresh_token()
    db.add(RefreshToken(user_id=user.id, token_hash=hashed, expires_at=utcnow() + timedelta(days=settings.refresh_token_days)))
    user.last_login_at = utcnow()
    db.commit()
    response.set_cookie(
        COOKIE, raw, max_age=settings.refresh_token_days * 86400, httponly=True,
        secure=settings.cookie_secure, samesite=settings.cookie_samesite, path="/api/auth",
    )
    return TokenOut(access_token=access, expires_in=ttl, user=UserOut.model_validate(user))


@router.post("/request-otp", response_model=OtpRequestOut, dependencies=[rate_limit("otp-ip", 10, 600)])
def request_otp(body: OtpRequest, request: Request, db: Session = Depends(get_db)):
    email = normalize_email(body.email)
    user = db.scalar(select(User).where(User.email == email))
    generic = "If this email can sign in, a code has been sent."
    otp = None
    if body.purpose == "login":
        eligible = user is not None and user.is_active and user.registration_status != RegistrationStatus.REJECTED
        # Unknown emails get the same response (no account enumeration) and nothing is sent.
        otp, wait = otp_service.request_otp(db, email, "login", deliver=eligible)
    else:
        if user is not None:
            raise AppError(409, "already_registered", "This email is already registered. Please sign in.")
        otp, wait = otp_service.request_otp(db, email, "register")
    return OtpRequestOut(
        message=generic if body.purpose == "login" else "A verification code has been sent.",
        resend_after_seconds=wait, expires_in_seconds=settings.otp_ttl_seconds,
        debug_otp=otp if settings.expose_debug_otp else None,
    )


@router.post("/verify-otp", response_model=TokenOut, dependencies=[rate_limit("verify-ip", 20, 600)])
def verify_otp(body: OtpVerify, response: Response, db: Session = Depends(get_db)):
    email = normalize_email(body.email)
    otp_service.verify_otp(db, email, "login", body.otp)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not user.is_active or user.registration_status == RegistrationStatus.REJECTED:
        raise AppError(403, "account_unavailable", "This account cannot sign in.")
    return issue_session(db, user, response)


@router.post("/refresh", response_model=TokenOut, dependencies=[rate_limit("refresh-ip", 60, 600)])
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    _check_origin(request)
    raw = request.cookies.get(COOKIE)
    if not raw:
        raise AppError(401, "no_session", "No active session.")
    token = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw)))
    if token is None:
        raise AppError(401, "invalid_session", "Session is no longer valid.")
    if token.revoked_at is not None:
        # A rotated token was replayed: assume theft and kill every session of this user.
        db.execute(update(RefreshToken).where(RefreshToken.user_id == token.user_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=utcnow()))
        db.commit()
        raise AppError(401, "session_revoked", "Session is no longer valid. Please sign in again.")
    if as_utc(token.expires_at) < utcnow():
        raise AppError(401, "session_expired", "Your session has expired. Please sign in again.")
    user = db.get(User, token.user_id)
    if user is None or not user.is_active or user.registration_status == RegistrationStatus.REJECTED:
        raise AppError(401, "invalid_session", "Session is no longer valid.")
    token.revoked_at = utcnow()  # rotate
    return issue_session(db, user, response)


@router.post("/logout", response_model=Message)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    _check_origin(request)
    raw = request.cookies.get(COOKIE)
    if raw:
        db.execute(update(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(raw)).values(revoked_at=utcnow()))
        db.commit()
    response.delete_cookie(COOKIE, path="/api/auth")
    return Message(message="Signed out.")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user

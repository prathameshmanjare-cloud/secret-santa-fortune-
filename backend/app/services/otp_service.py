from datetime import timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import AppError
from app.core.security import as_utc, generate_otp, hash_otp, utcnow, verify_otp_hash
from app.models import OtpVerification
from app.services import mailer


def request_otp(db: Session, email: str, purpose: str, *, deliver: bool = True) -> tuple[str | None, int]:
    """Create + send an OTP. Returns (otp, resend_after). `deliver=False` only enforces limits."""
    now = utcnow()
    db.execute(delete(OtpVerification).where(OtpVerification.created_at < now - timedelta(days=1)))

    last = db.scalar(
        select(OtpVerification).where(OtpVerification.email == email).order_by(OtpVerification.id.desc()).limit(1)
    )
    if last is not None:
        wait = settings.otp_resend_cooldown_seconds - (now - as_utc(last.created_at)).total_seconds()
        if wait > 0:
            raise AppError(429, "otp_cooldown", f"Please wait {int(wait) + 1}s before requesting another OTP.",
                           {"retry_after": int(wait) + 1}, headers={"Retry-After": str(int(wait) + 1)})
    hourly = db.scalar(
        select(func.count()).select_from(OtpVerification).where(
            OtpVerification.email == email, OtpVerification.created_at > now - timedelta(hours=1)
        )
    )
    if hourly >= settings.otp_max_per_hour:
        raise AppError(429, "otp_limit", "Too many OTP requests for this email. Try again in an hour.")
    if not deliver:
        return None, settings.otp_resend_cooldown_seconds

    otp = generate_otp()
    record = OtpVerification(
        email=email, purpose=purpose, otp_hash=hash_otp(email, purpose, otp),
        expires_at=now + timedelta(seconds=settings.otp_ttl_seconds), attempts=0, created_at=now,
    )
    db.add(record)
    db.flush()
    try:
        mailer.send_otp(email, otp)
    except Exception:
        db.rollback()
        raise
    db.commit()
    return otp, settings.otp_resend_cooldown_seconds


def verify_otp(db: Session, email: str, purpose: str, otp: str) -> None:
    """Raises AppError unless `otp` is the live, unexpired, in-limit code for this email+purpose."""
    now = utcnow()
    record = db.scalar(
        select(OtpVerification)
        .where(OtpVerification.email == email, OtpVerification.purpose == purpose,
               OtpVerification.verified_at.is_(None))
        .order_by(OtpVerification.id.desc()).limit(1)
    )
    if record is None:
        raise AppError(400, "invalid_otp", "That code is not valid. Request a new one.")
    if as_utc(record.expires_at) < now:
        raise AppError(400, "otp_expired", "That code has expired. Request a new one.")
    if record.attempts >= settings.otp_max_attempts:
        raise AppError(429, "otp_locked", "Too many wrong attempts. Request a new code.")

    record.attempts += 1
    if not verify_otp_hash(email, purpose, otp, record.otp_hash):
        db.commit()  # persist the attempt before failing
        left = settings.otp_max_attempts - record.attempts
        raise AppError(400, "invalid_otp", "That code is not correct." + (f" {left} attempt(s) left." if left else " Request a new code."))
    record.verified_at = now  # single use
    db.commit()

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt

from app.core.config import settings
from app.core.errors import AppError


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(dt: datetime | None) -> datetime | None:
    """SQLite returns naive datetimes; PostgreSQL returns aware ones. Normalise."""
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


# ---------- OTP ----------
def generate_otp() -> str:
    n = settings.otp_length
    return f"{secrets.randbelow(10 ** n):0{n}d}"


def hash_otp(email: str, purpose: str, otp: str) -> str:
    msg = f"{email}:{purpose}:{otp}".encode()
    return hmac.new(settings.otp_secret.encode(), msg, hashlib.sha256).hexdigest()


def verify_otp_hash(email: str, purpose: str, otp: str, expected: str) -> bool:
    return hmac.compare_digest(hash_otp(email, purpose, otp), expected)


# ---------- JWT ----------
def create_access_token(user_id: int) -> tuple[str, int]:
    now = utcnow()
    expires = now + timedelta(minutes=settings.access_token_minutes)
    payload = {
        "sub": str(user_id),
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
        "jti": uuid.uuid4().hex,
    }
    token = jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    return token, settings.access_token_minutes * 60


def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError:
        raise AppError(401, "token_expired", "Your session has expired. Please sign in again.")
    except jwt.PyJWTError:
        raise AppError(401, "invalid_token", "Invalid authentication token.")
    if payload.get("type") != "access" or "sub" not in payload:
        raise AppError(401, "invalid_token", "Invalid authentication token.")
    return payload


# ---------- refresh tokens (opaque, stored hashed) ----------
def new_refresh_token() -> tuple[str, str]:
    raw = secrets.token_urlsafe(48)
    return raw, hash_refresh_token(raw)


def hash_refresh_token(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()

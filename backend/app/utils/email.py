from email_validator import EmailNotValidError, validate_email

from app.core.errors import AppError


def normalize_email(raw: str) -> str:
    """Trim, validate and lowercase. The result is the account identifier everywhere."""
    s = (raw or "").strip()
    if not s:
        raise AppError(422, "invalid_email", "Enter your email address.")
    try:
        return validate_email(s, check_deliverability=False).normalized.lower()
    except EmailNotValidError:
        raise AppError(422, "invalid_email", "Enter a valid email address.")

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_SECRET = "dev-only-insecure-secret-change-me-0123456789abcdef"


class Settings(BaseSettings):
    """All configuration comes from environment variables (see .env.example)."""

    model_config = SettingsConfigDict(env_file=Path(__file__).resolve().parents[2] / ".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Secret Santa 2026"
    club_name: str = "Rotaract Club of Pune City Fortune"
    tagline: str = "A Little Mystery, A Lot of Magic."
    environment: str = "development"  # development | test | production

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/secret_santa"

    # --- auth ---
    jwt_secret: str = DEV_SECRET
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 14
    cookie_secure: bool = False
    cookie_samesite: str = "lax"  # use "none" only when frontend and API are on different sites

    # --- OTP ---
    otp_pepper: str = ""  # falls back to jwt_secret
    otp_length: int = 6
    otp_ttl_seconds: int = 300
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 30
    otp_max_per_hour: int = 5

    # --- Email (OTP delivery): console | smtp | resend | brevo | gmailscript ---
    email_provider: str = "console"
    email_from: str = "Secret Santa 2026 <no-reply@example.com>"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    smtp_ssl: bool = False  # implicit TLS (port 465)
    resend_api_key: str = ""
    brevo_api_key: str = ""
    gmail_script_url: str = ""  # Google Apps Script web app that sends through your Gmail (HTTPS)
    gmail_script_key: str = ""

    # --- Cloudinary (profile images) ---
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    cloudinary_folder: str = "secret-santa-2026/avatars"
    upload_dir: str = "uploads"  # local fallback, development only
    max_upload_bytes: int = 2 * 1024 * 1024

    # --- web ---
    cors_origins: str = "http://localhost:5173"
    rate_limit_enabled: bool = True

    # --- bootstrap ---
    admin_bootstrap_email: str = ""
    admin_bootstrap_name: str = "Club Admin"

    @field_validator("database_url")
    @classmethod
    def _normalise_db_url(cls, v: str) -> str:
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        if v.startswith("postgresql://"):
            v = "postgresql+psycopg://" + v[len("postgresql://"):]
        return v

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def otp_secret(self) -> str:
        return self.otp_pepper or self.jwt_secret

    @property
    def expose_debug_otp(self) -> bool:
        """The OTP is echoed back ONLY with the console provider outside production."""
        return (not self.is_production) and self.email_provider == "console"

    def production_problems(self) -> list[str]:
        problems: list[str] = []
        if self.jwt_secret == DEV_SECRET or len(self.jwt_secret) < 32:
            problems.append("JWT_SECRET must be a random string of at least 32 characters")
        if self.email_provider not in ("smtp", "resend", "brevo", "gmailscript"):
            problems.append("EMAIL_PROVIDER must be 'smtp', 'resend', 'brevo' or 'gmailscript' in production")
        if self.email_provider == "smtp" and not (self.smtp_host and self.email_from):
            problems.append("SMTP_HOST and EMAIL_FROM are required")
        if self.email_provider == "gmailscript" and not (self.gmail_script_url and self.gmail_script_key):
            problems.append("GMAIL_SCRIPT_URL and GMAIL_SCRIPT_KEY are required")
        if self.email_provider == "brevo" and not (self.brevo_api_key and self.email_from):
            problems.append("BREVO_API_KEY and EMAIL_FROM are required")
        if self.email_provider == "resend" and not (self.resend_api_key and self.email_from):
            problems.append("RESEND_API_KEY and EMAIL_FROM are required")
        if not self.cookie_secure:
            problems.append("COOKIE_SECURE must be true (HTTPS) in production")
        if not self.cors_origin_list or any(o == "*" for o in self.cors_origin_list):
            problems.append("CORS_ORIGINS must list the exact frontend origin(s)")
        return problems

    @property
    def cloudinary_enabled(self) -> bool:
        return bool(self.cloudinary_cloud_name and self.cloudinary_api_key and self.cloudinary_api_secret)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

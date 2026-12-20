import re
from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.models import RegistrationStatus, Role
from app.schemas.common import ORM


def _clean(v: str | None) -> str | None:
    if v is None:
        return None
    v = re.sub(r"\s+", " ", v).strip()
    return v or None


class UserOut(ORM):
    id: int
    full_name: str
    email: str
    profile_image: str | None
    childhood_photo: str | None = None
    membership_info: str | None
    role: Role
    registration_status: RegistrationStatus
    is_active: bool
    created_at: datetime


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    membership_info: str | None = Field(default=None, max_length=255)

    @field_validator("full_name", "membership_info")
    @classmethod
    def _c(cls, v):
        return _clean(v)


class OtpRequest(BaseModel):
    email: str = Field(max_length=254)
    purpose: str = Field(default="login", pattern="^(login|register)$")


class OtpRequestOut(BaseModel):
    message: str
    resend_after_seconds: int
    expires_in_seconds: int
    debug_otp: str | None = None  # present ONLY with the console email provider outside production


class OtpVerify(BaseModel):
    email: str = Field(max_length=254)
    otp: str = Field(min_length=4, max_length=8, pattern=r"^\d+$")


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserOut


class RegistrationIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=254)
    membership_info: str | None = Field(default=None, max_length=255)
    invitation_code: str = Field(min_length=3, max_length=40)
    otp: str = Field(min_length=4, max_length=8, pattern=r"^\d+$")

    @field_validator("full_name", "membership_info")
    @classmethod
    def _c(cls, v):
        return _clean(v)


class RegistrationStatusOut(BaseModel):
    registration_status: RegistrationStatus
    message: str

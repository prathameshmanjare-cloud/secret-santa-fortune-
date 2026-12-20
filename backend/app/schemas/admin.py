from datetime import datetime

from pydantic import BaseModel, Field, field_validator

from app.models import RegistrationStatus, Role
from app.schemas.common import ORM
from app.schemas.user import _clean


class AdminMemberCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=254)
    membership_info: str | None = Field(default=None, max_length=255)
    role: Role = Role.MEMBER

    @field_validator("full_name", "membership_info")
    @classmethod
    def _c(cls, v):
        return _clean(v)


class AdminMemberUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    membership_info: str | None = Field(default=None, max_length=255)
    is_active: bool | None = None
    is_eligible: bool | None = None
    role: Role | None = None


class AdminMemberOut(ORM):
    id: int
    full_name: str
    email: str
    profile_image: str | None
    membership_info: str | None
    role: Role
    registration_status: RegistrationStatus
    is_active: bool
    is_eligible: bool = False
    created_at: datetime


class ImportResult(BaseModel):
    created: int
    skipped: list[dict]
    errors: list[dict]


class GenerateIn(BaseModel):
    confirm_regenerate: bool = False


class ReassignIn(BaseModel):
    remove_user_ids: list[int] = []
    reason: str = Field(default="", max_length=500)
    confirm: bool = False
    confirmation_text: str | None = None
    dry_run: bool = True


class ReportAction(BaseModel):
    action: str = Field(pattern="^(DISMISS|HIDE_MESSAGE|WARN_SENDER)$")
    note: str | None = Field(default=None, max_length=500)


class DiscloseIn(BaseModel):
    justification: str = Field(min_length=10, max_length=500)


class RejectIn(BaseModel):
    reason: str | None = Field(default=None, max_length=300)

from datetime import datetime

from pydantic import BaseModel, Field, HttpUrl, field_validator

from app.schemas.common import ORM


def _tags(v: list[str]) -> list[str]:
    out: list[str] = []
    for t in v:
        t = " ".join(str(t).split())[:60]
        if t and t.lower() not in [o.lower() for o in out]:
            out.append(t)
    return out[:15]


class WishlistItemIn(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    description: str | None = Field(default=None, max_length=1000)
    product_url: HttpUrl | None = None
    priority: bool = False


class WishlistItemOut(ORM):
    id: int
    title: str
    description: str | None
    product_url: str | None
    priority: bool


class WishlistProfileIn(BaseModel):
    favourite_colours: list[str] = []
    hobbies: list[str] = []
    favourite_snacks: list[str] = []
    favourite_brands: list[str] = []
    interests: list[str] = []
    preferences: str | None = Field(default=None, max_length=2000)
    dislikes: str | None = Field(default=None, max_length=2000)

    @field_validator("favourite_colours", "hobbies", "favourite_snacks", "favourite_brands", "interests")
    @classmethod
    def _t(cls, v):
        return _tags(v)


class WishlistOut(ORM):
    favourite_colours: list[str]
    hobbies: list[str]
    favourite_snacks: list[str]
    favourite_brands: list[str]
    interests: list[str]
    preferences: str | None
    dislikes: str | None
    items: list[WishlistItemOut]
    completion_percent: int = 0
    updated_at: datetime | None = None

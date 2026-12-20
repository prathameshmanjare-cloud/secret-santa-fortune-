from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class MessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    kind: str = Field(default="text", pattern="^(text|hint)$")

    @field_validator("message")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Message cannot be empty")
        return v


class MessageOut(BaseModel):
    id: int
    conversation_id: int
    message: str
    kind: str
    created_at: datetime
    read_at: datetime | None
    is_mine: bool
    sender_label: str  # "You", "Secret Santa" or the recipient's first name - never an id
    removed: bool = False


class ConversationOut(BaseModel):
    id: int
    my_role: str  # "santa" | "recipient"
    counterpart_label: str
    counterpart_image: str | None  # only ever the recipient's image, shown to their Santa
    unread_count: int
    last_message: str | None
    last_message_at: datetime | None


class ConversationDetail(BaseModel):
    conversation: ConversationOut
    messages: list[MessageOut]


class ReportIn(BaseModel):
    message_id: int
    reason: str = Field(min_length=3, max_length=500)

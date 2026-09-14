from typing import Any, Literal
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.enums.notification import NotificationChannel

# Plafond d'amplification : un appel API ne doit pas pouvoir declencher un envoi
# massif a moindre cout. Au-dela, la requete est rejetee.
MAX_RECIPIENTS_PER_NOTIFICATION = 100


class NotificationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: str = Field(default_factory=lambda: str(uuid4()), min_length=1, max_length=120)
    event_type: str = Field(min_length=1, max_length=120)
    template_key: str = Field(min_length=1, max_length=120)
    locale: str | None = Field(default=None, max_length=12)
    channels: list[NotificationChannel]
    recipients: dict[NotificationChannel, list[str]]
    variables: dict[str, Any] = Field(default_factory=dict)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="before")
    @classmethod
    def accept_single_channel_contract(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        data = dict(data)
        if "channel" in data and "channels" not in data:
            data["channels"] = [data["channel"]]
        if "recipient" in data and "recipients" not in data and "channel" in data:
            data["recipients"] = {data["channel"]: [data["recipient"]]}
        data.pop("channel", None)
        data.pop("recipient", None)
        return data

    @field_validator("channels")
    @classmethod
    def channels_must_be_unique(cls, value: list[NotificationChannel]) -> list[NotificationChannel]:
        if not value:
            raise ValueError("channels must not be empty")
        if len(value) != len(set(value)):
            raise ValueError("channels must be unique")
        return value

    @field_validator("recipients")
    @classmethod
    def recipients_must_be_limited(cls, value: dict[NotificationChannel, list[str]]) -> dict[NotificationChannel, list[str]]:
        total = 0
        for channel, recipients in value.items():
            if not recipients:
                continue
            if any(not recipient or not recipient.strip() for recipient in recipients):
                raise ValueError(f"empty recipient in channel {channel.value}")
            if len(set(recipients)) != len(recipients):
                raise ValueError(f"duplicate recipient in channel {channel.value}")
            total += len(recipients)
        if total > MAX_RECIPIENTS_PER_NOTIFICATION:
            raise ValueError(
                f"too many recipients: {total} exceeds max {MAX_RECIPIENTS_PER_NOTIFICATION}"
            )
        return value

    @model_validator(mode="after")
    def recipients_must_match_channels(self) -> "NotificationRequest":
        missing = [channel.value for channel in self.channels if not self.recipients.get(channel)]
        if missing:
            raise ValueError(f"missing recipients for channels: {', '.join(missing)}")
        return self


class NotificationAccepted(BaseModel):
    event_id: str
    status: Literal["accepted"]


class NotificationStatusResponse(BaseModel):
    id: str
    event_id: str
    event_type: str
    template_key: str
    status: str
    attempts: int
    last_error: str | None

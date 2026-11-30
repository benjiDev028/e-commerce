from __future__ import annotations

from enum import Enum
from uuid import UUID

import httpx

from app.core.config import settings
from app.core.logging import get_logger
from app.db.models.user import User


logger = get_logger("notification_client")


class NotificationChannel(str, Enum):
    EMAIL = "email"
    SMS = "sms"


class NotificationClient:
    def __init__(self, base_url: str | None = None):
        self.base_url = (base_url or settings.NOTIFICATION_URL).rstrip("/")
        self.enabled = settings.NOTIFICATION_ENABLED
        self.timeout = settings.NOTIFICATION_TIMEOUT_SECONDS
        self._headers = {"X-API-Key": settings.NOTIFICATION_API_KEY} if settings.NOTIFICATION_API_KEY else None

    async def send_email(
        self,
        *,
        event_id: str,
        event_type: str,
        user: User,
        template_key: str,
        variables: dict,
    ) -> None:
        await self._send(
            {
                "event_id": event_id,
                "event_type": event_type,
                "template_key": template_key,
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": [NotificationChannel.EMAIL.value],
                "recipients": {NotificationChannel.EMAIL.value: [user.email]},
                "variables": _user_variables(user) | variables,
                "metadata": {"source": settings.PROJECT_NAME, "user_id": str(user.id)},
            }
        )

    async def send_password_reset(self, *, user: User, code: str, reset_id: UUID) -> None:
        channels = [NotificationChannel.EMAIL.value]
        recipients: dict[str, list[str]] = {NotificationChannel.EMAIL.value: [user.email]}

        if user.phone_number:
            channels.append(NotificationChannel.SMS.value)
            recipients[NotificationChannel.SMS.value] = [user.phone_number]

        await self._send(
            {
                "event_id": f"user-password-reset-{user.id}-{reset_id}",
                "event_type": "user.password_reset_requested",
                "template_key": "user_password_reset",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": channels,
                "recipients": recipients,
                "variables": _user_variables(user) | {"code": code, "expires_in_minutes": 15},
                "metadata": {"source": settings.PROJECT_NAME, "user_id": str(user.id)},
            },
            critical=True,
        )

    async def send_verification_code(self, *, user: User, code: str, verification_id: UUID) -> None:
        channels = [NotificationChannel.EMAIL.value]
        recipients: dict[str, list[str]] = {NotificationChannel.EMAIL.value: [user.email]}

        if user.phone_number:
            channels.append(NotificationChannel.SMS.value)
            recipients[NotificationChannel.SMS.value] = [user.phone_number]

        await self._send(
            {
                "event_id": f"user-verification-{user.id}-{verification_id}",
                "event_type": "user.verification_code_requested",
                "template_key": "user_verification_code",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": channels,
                "recipients": recipients,
                "variables": _user_variables(user) | {"code": code, "expires_in_minutes": 10},
                "metadata": {"source": settings.PROJECT_NAME, "user_id": str(user.id)},
            },
            critical=True,
        )

    async def send_email_change_code(self, *, user: User, new_email: str, code: str, verification_id: UUID) -> None:
        """Code envoyé à la NOUVELLE adresse (pas encore celle du compte)."""
        await self._send(
            {
                "event_id": f"user-email-change-{user.id}-{verification_id}",
                "event_type": "user.email_change_requested",
                "template_key": "user_email_change_code",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": [NotificationChannel.EMAIL.value],
                "recipients": {NotificationChannel.EMAIL.value: [new_email]},
                "variables": _user_variables(user) | {
                    "code": code,
                    "expires_in_minutes": 10,
                    "new_email": new_email,
                },
                "metadata": {"source": settings.PROJECT_NAME, "user_id": str(user.id)},
            },
            critical=True,
        )

    async def send_email_changed_alert(self, *, user: User, old_email: str, new_email: str) -> None:
        """Alerte de sécurité envoyée à l'ANCIENNE adresse une fois le changement effectué."""
        await self._send(
            {
                "event_id": f"user-email-changed-{user.id}",
                "event_type": "user.email_changed",
                "template_key": "user_email_changed",
                "locale": settings.NOTIFICATION_LOCALE,
                "channels": [NotificationChannel.EMAIL.value],
                "recipients": {NotificationChannel.EMAIL.value: [old_email]},
                "variables": _user_variables(user) | {
                    "old_email": old_email,
                    "new_email": new_email,
                },
                "metadata": {"source": settings.PROJECT_NAME, "user_id": str(user.id)},
            }
        )

    async def _send(self, payload: dict, critical: bool = False) -> None:
        if not self.enabled:
            logger.info("notification skipped because NOTIFICATION_ENABLED=false")
            return

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(
                    f"{self.base_url}/notifications",
                    json=payload,
                    headers=self._headers,
                )
            response.raise_for_status()
        except Exception as exc:
            event_type = payload.get("event_type")
            logger.error("notification enqueue failed event_type=%s error=%s", event_type, exc)
            if critical and not settings.NOTIFICATION_FAIL_OPEN:
                raise


def _user_variables(user: User) -> dict:
    first_name = user.first_name or "client"
    return {
        "user_id": str(user.id),
        "email": user.email,
        "first_name": first_name,
        "last_name": user.last_name or "",
        "full_name": _full_name(user),
    }


def _full_name(user: User) -> str:
    parts = [user.first_name, user.last_name]
    value = " ".join(part for part in parts if part)
    return value or user.email


def notification_event_id(prefix: str, user_id: UUID, suffix: str | None = None) -> str:
    if suffix:
        return f"{prefix}-{user_id}-{suffix}"
    return f"{prefix}-{user_id}"

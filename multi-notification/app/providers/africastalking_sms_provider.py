import httpx

from app.core.config import settings
from app.enums.notification import NotificationChannel
from app.providers.base import DeliveryMessage, DeliveryResult


class AfricasTalkingSmsProvider:
    name = "africastalking"
    channel = NotificationChannel.SMS

    async def send(self, message: DeliveryMessage) -> DeliveryResult:
        if not settings.africastalking_username or not settings.africastalking_api_key:
            raise RuntimeError(
                "AFRICASTALKING_USERNAME and AFRICASTALKING_API_KEY are required "
                "when SMS_PROVIDER=africastalking"
            )

        payload = {
            "username": settings.africastalking_username,
            "to": message.recipient,
            "message": message.text,
        }
        if settings.africastalking_sender_id:
            payload["from"] = settings.africastalking_sender_id

        headers = {
            "apiKey": settings.africastalking_api_key,
            "Accept": "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
        }

        async with httpx.AsyncClient(timeout=settings.africastalking_timeout_seconds) as client:
            response = await client.post(
                f"{settings.africastalking_base_url.rstrip('/')}/messaging",
                data=payload,
                headers=headers,
            )

        response.raise_for_status()
        data = response.json()
        _ensure_successful_recipient(data)
        message_id = _extract_message_id(data)
        return DeliveryResult(provider=self.name, message_id=message_id, raw_response=data)


def _extract_message_id(data: dict) -> str | None:
    recipients = (
        data.get("SMSMessageData", {})
        .get("Recipients", [])
    )
    if recipients and isinstance(recipients[0], dict):
        return recipients[0].get("messageId") or recipients[0].get("message_id")
    return None


def _ensure_successful_recipient(data: dict) -> None:
    recipients = data.get("SMSMessageData", {}).get("Recipients", [])
    if not recipients:
        raise RuntimeError(f"Africa's Talking returned no recipients: {data}")

    failed = []
    for recipient in recipients:
        status = str(recipient.get("status", ""))
        status_code = recipient.get("statusCode")
        if status.lower() == "success" or status_code in {101, 102}:
            continue
        failed.append(
            {
                "number": recipient.get("number"),
                "status": status,
                "statusCode": status_code,
            }
        )

    if failed:
        raise RuntimeError(f"Africa's Talking rejected recipient(s): {failed}")

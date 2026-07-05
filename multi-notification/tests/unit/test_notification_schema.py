from app.db.schemas.notification import NotificationRequest
from app.enums.notification import NotificationChannel


def test_accepts_single_channel_contract():
    request = NotificationRequest.model_validate(
        {
            "event_type": "user.welcome",
            "template_key": "welcome",
            "channel": "sms",
            "recipient": "+243000000000",
            "variables": {"first_name": "Daniel"},
        }
    )

    assert request.channels == [NotificationChannel.SMS]
    assert request.recipients[NotificationChannel.SMS] == ["+243000000000"]


def test_accepts_multi_channel_contract():
    request = NotificationRequest.model_validate(
        {
            "event_id": "order-1",
            "event_type": "order.created",
            "template_key": "order_created",
            "channels": ["sms", "email"],
            "recipients": {
                "sms": ["+243000000000"],
                "email": ["client@example.com"],
            },
            "variables": {
                "customer_name": "Daniel",
                "order_id": "ORD-1",
                "total": "10.00",
                "currency": "USD",
            },
        }
    )

    assert request.event_id == "order-1"
    assert request.channels == [NotificationChannel.SMS, NotificationChannel.EMAIL]

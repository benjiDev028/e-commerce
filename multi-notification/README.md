# Multi-notification

Micro-service de notifications asynchrones, reutilisable entre projets.

## Role

Le service expose une API pour accepter une demande de notification, publie cette demande dans RabbitMQ, puis un ou plusieurs workers consomment la file pour envoyer les messages.

```text
service metier -> Notification API -> RabbitMQ -> Notification Worker -> SMS / Email
```

Canaux supportes:

- SMS via Africa's Talking
- Email via SMTP
- providers `log` en developpement

Templates:

- Mustache
- fichiers dans `app/templates/{locale}`
- fallback sur `DEFAULT_LOCALE`

## Modes

```bash
SERVICE_MODE=api
SERVICE_MODE=worker
SERVICE_MODE=all
```

En production, preferer `api` et `worker` dans des containers separes. Les workers peuvent etre scales horizontalement.

## Contrat

```json
{
  "event_id": "order-123-created",
  "event_type": "order.created",
  "template_key": "order_created",
  "locale": "fr",
  "channels": ["sms", "email"],
  "recipients": {
    "sms": ["+243000000000"],
    "email": ["client@example.com"]
  },
  "variables": {
    "customer_name": "Daniel",
    "order_id": "ORD-123",
    "total": "50.00",
    "currency": "USD"
  },
  "metadata": {
    "source": "order-service"
  }
}
```

Compatibilite simple canal:

```json
{
  "event_type": "user.welcome",
  "template_key": "welcome",
  "channel": "sms",
  "recipient": "+243000000000",
  "variables": {
    "first_name": "Daniel"
  }
}
```

## API

```bash
curl -X POST http://localhost:9005/v1/notifications \
  -H "Content-Type: application/json" \
  -d '{
    "event_type": "order.created",
    "template_key": "order_created",
    "channels": ["sms"],
    "recipients": {"sms": ["+243000000000"]},
    "variables": {
      "customer_name": "Daniel",
      "order_id": "ORD-123",
      "total": "50.00",
      "currency": "USD"
    }
  }'
```

Suivi:

```bash
curl http://localhost:9005/v1/notifications/{event_id}
```

## Configuration providers

Developpement:

```text
EMAIL_PROVIDER=log
SMS_PROVIDER=log
```

SMTP:

```text
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USERNAME=...
SMTP_PASSWORD=...
SMTP_FROM_EMAIL=no-reply@example.com
SMTP_FROM_NAME=Notifications
```

Africa's Talking:

```text
SMS_PROVIDER=africastalking
AFRICASTALKING_USERNAME=sandbox
AFRICASTALKING_API_KEY=...
AFRICASTALKING_SENDER_ID=
```

## RabbitMQ

Files declarees automatiquement:

- `notification.requests`
- `notification.requests.retry`
- `notification.requests.dlq`

Exchanges:

- `notification.events`
- `notification.retry`
- `notification.dlx`

Les workers utilisent `x-attempt`, une retry queue avec TTL, puis DLQ apres `MAX_DELIVERY_ATTEMPTS`.

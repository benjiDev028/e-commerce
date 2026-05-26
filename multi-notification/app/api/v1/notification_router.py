from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.db.schemas.notification import (
    NotificationAccepted,
    NotificationRequest,
    NotificationStatusResponse,
)
from app.queues.broker import connected_broker
from app.repositories.notification_repository import NotificationRepository
from app.services.notification_service import NotificationService


router = APIRouter(prefix="/v1/notifications", tags=["notifications"])


@router.post("", response_model=NotificationAccepted, status_code=status.HTTP_202_ACCEPTED)
async def enqueue_notification(
    payload: NotificationRequest,
    db: AsyncSession = Depends(get_db),
) -> NotificationAccepted:
    service = NotificationService(db)
    await service.create_tracking_record(payload)

    async with connected_broker() as broker:
        await broker.publish(payload)

    return NotificationAccepted(event_id=payload.event_id, status="accepted")


@router.get("/{event_id}", response_model=NotificationStatusResponse)
async def get_notification(
    event_id: str,
    db: AsyncSession = Depends(get_db),
) -> NotificationStatusResponse:
    repository = NotificationRepository(db)
    notification = await repository.get_by_event_id(event_id)
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    return NotificationStatusResponse(
        id=notification.id,
        event_id=notification.event_id,
        event_type=notification.event_type,
        template_key=notification.template_key,
        status=notification.status,
        attempts=notification.attempts,
        last_error=notification.last_error,
    )

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.api_security import require_api_key
from app.core.logging import logger
from app.db.database import get_db
from app.db.schemas.notification import (
    NotificationAccepted,
    NotificationRequest,
    NotificationStatusResponse,
)
from app.enums.notification import NotificationStatus
from app.queues.broker import connected_broker
from app.repositories.notification_repository import NotificationRepository
from app.services.notification_service import NotificationService

router = APIRouter(
    prefix="/v1/notifications",
    tags=["notifications"],
    dependencies=[Depends(require_api_key)],
)


@router.post("", response_model=NotificationAccepted, status_code=status.HTTP_202_ACCEPTED)
async def enqueue_notification(
    payload: NotificationRequest,
    db: AsyncSession = Depends(get_db),
) -> NotificationAccepted:
    service = NotificationService(db)

    # Publier d'abord : si le broker est down, aucune ligne PENDING orpheline n'est
    # laissee en base. En cas d'echec, on conserve une trace FAILED (au lieu d'un
    # PENDING fantome) et on repond 502 pour que le client puisse retenter.
    try:
        async with connected_broker() as broker:
            await broker.publish(payload)
    except Exception as exc:
        logger.exception("broker publish failed event_id=%s", payload.event_id)
        await service.create_tracking_record(
            payload,
            status=NotificationStatus.FAILED.value,
            last_error=f"broker publish failed: {exc}",
        )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Notification broker unavailable, notification not enqueued",
        ) from exc

    # Persister apres succès de la publication. Si l'insert echoue (DB down, etc.),
    # le worker recree himself le record de tracking a la consommation : pas d'orphelin.
    await service.create_tracking_record(payload)
    return NotificationAccepted(event_id=payload.event_id, status="accepted")


@router.get("/{event_id}", response_model=NotificationStatusResponse)
async def get_notification(
    event_id: str,
    db: AsyncSession = Depends(get_db),
) -> NotificationStatusResponse:
    repository = NotificationRepository(db)
    notification = await repository.get_by_event_id(event_id)
    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification introuvable.")
    return NotificationStatusResponse(
        id=notification.id,
        event_id=notification.event_id,
        event_type=notification.event_type,
        template_key=notification.template_key,
        status=notification.status,
        attempts=notification.attempts,
        last_error=notification.last_error,
    )
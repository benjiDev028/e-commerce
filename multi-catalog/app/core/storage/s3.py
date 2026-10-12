import uuid as uuid_lib

import boto3
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, status

from app.core.config import settings
from app.core.logging import get_logger
from app.core.storage.image_type import EXT_BY_CONTENT_TYPE

logger = get_logger("s3")

_PRESIGN_TTL = 3600  # 1 heure


def _get_client():
    return boto3.client(
        "s3",
        region_name=settings.AWS_S3_REGION,
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
    )


def _cdn_url(key: str) -> str:
    if settings.AWS_CLOUDFRONT_URL:
        return f"{settings.AWS_CLOUDFRONT_URL.rstrip('/')}/{key}"
    return f"https://{settings.AWS_S3_BUCKET}.s3.{settings.AWS_S3_REGION}.amazonaws.com/{key}"


def generate_presigned_upload(product_id: str, filename: str, content_type: str) -> dict:
    """
    Génère une presigned URL PUT S3.
    L'owner upload directement depuis le browser, le backend ne touche pas le fichier.
    """
    if not settings.AWS_S3_BUCKET:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Storage not configured",
        )

    # Extension imposée par le type déclaré (signé dans l'URL), jamais par le nom.
    ext = EXT_BY_CONTENT_TYPE[content_type]
    key = f"products/{product_id}/{uuid_lib.uuid4()}.{ext}"

    try:
        client = _get_client()
        presigned_url = client.generate_presigned_url(
            "put_object",
            Params={
                "Bucket": settings.AWS_S3_BUCKET,
                "Key": key,
                "ContentType": content_type,
            },
            ExpiresIn=_PRESIGN_TTL,
        )
    except (BotoCoreError, ClientError) as e:
        logger.error(f"s3 presign error: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="L'envoi du fichier a échoué. Réessayez dans un instant.",
        )

    logger.info(f"presigned_url generated product_id={product_id} key={key}")
    return {
        "presigned_url": presigned_url,
        "cdn_url": _cdn_url(key),
        "expires_in": _PRESIGN_TTL,
    }

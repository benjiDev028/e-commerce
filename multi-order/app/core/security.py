from jose import ExpiredSignatureError, JWTError, jwt

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("security")


def decode_bearer_token(token: str) -> dict | None:
    try:
        unverified = jwt.get_unverified_claims(token)
    except JWTError as exc:
        logger.warning(f"SECURITY malformed_token: {exc}")
        return None

    if unverified.get("type") == "service":
        return _decode_service_token(token)
    return _decode_customer_token(token)


def _decode_customer_token(token: str) -> dict | None:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
        if payload.get("type") != "access":
            logger.warning("SECURITY invalid_token_type")
            return None
        payload["_actor_type"] = "user"
        return payload
    except ExpiredSignatureError:
        logger.warning("SECURITY token_expired")
        return None
    except JWTError as exc:
        logger.warning(f"SECURITY invalid_token: {exc}")
        return None


def _decode_service_token(token: str) -> dict | None:
    try:
        payload = jwt.decode(
            token,
            settings.service_jwt_secret,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.service_jwt_issuer,
            audience=settings.service_jwt_audience,
        )
        if payload.get("type") != "service":
            logger.warning("SECURITY invalid_service_token_type")
            return None
        payload["_actor_type"] = "service"
        return payload
    except ExpiredSignatureError:
        logger.warning("SECURITY service_token_expired")
        return None
    except JWTError as exc:
        logger.warning(f"SECURITY invalid_service_token: {exc}")
        return None

from jose import jwt, JWTError, ExpiredSignatureError

from app.core.config import settings


def decode_access_token(token: str) -> dict | None:
    """Decode JWT token and return payload or None if invalid."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
        )
        if payload.get("type") != "access":
            return None
        return payload
    except (JWTError, ExpiredSignatureError):
        return None

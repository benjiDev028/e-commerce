from fastapi import HTTPException, status
from jose import jwt, JWTError, ExpiredSignatureError

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("security")


def decode_token(token: str, expected_type: str = "access") -> dict:
    """Decode et valide un JWT émis par multi-user (même secret partagé)."""
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.ALGORITHM],
            issuer=settings.JWT_ISSUER,
            audience=settings.JWT_AUDIENCE,
        )

        if payload.get("type") != expected_type:
            logger.warning("SECURITY invalid_token_type")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Connectez-vous pour continuer.",
            )

        return payload

    except ExpiredSignatureError:
        logger.warning("SECURITY token_expired")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre session a expiré. Reconnectez-vous.",
        )

    except JWTError:
        logger.warning("SECURITY invalid_token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connectez-vous pour continuer.",
        )

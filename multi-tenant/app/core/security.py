from jose import jwt, JWTError, ExpiredSignatureError
from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("security")


def decode_token(token: str) -> dict:
    """
    Décode et valide un JWT émis par l'identity service.
    On valide uniquement le secret et l'algorithme (pas l'audience
    car le token est émis par un service tiers).
    """
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.ALGORITHM],
            options={"verify_aud": False},
        )

        if payload.get("type") != "access":
            logger.warning("SECURITY invalid_token_type")
            return None

        return payload

    except ExpiredSignatureError:
        logger.warning("SECURITY token_expired")
        return None

    except JWTError as e:
        logger.warning(f"SECURITY invalid_token: {e}")
        return None

# app/core/security.py

from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from jose import jwt, JWTError, ExpiredSignatureError
from passlib.context import CryptContext
import asyncio
import base64
import hashlib
import uuid

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("security")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


# =========================================================
# 🔐 PASSWORD UTILS
# =========================================================

def _bcrypt_input(password: str) -> str:
    """bcrypt ignore tout au-delà de 72 octets : un mot de passe plus long est
    d'abord condensé (SHA-256, 44 caractères) pour que toute sa longueur compte.
    Les mots de passe de 72 octets ou moins passent tels quels (hashs existants inchangés)."""
    raw = password.encode("utf-8")
    if len(raw) <= 72:
        return password
    return base64.b64encode(hashlib.sha256(raw).digest()).decode("ascii")


def hash_password(password: str) -> str:
    """
    Hash sécurisé avec bcrypt (toute longueur, voir _bcrypt_input)
    """
    return pwd_context.hash(_bcrypt_input(password))


def verify_password(plain: str, hashed: str) -> bool:
    """
    Vérifie un mot de passe
    """
    try:
        return pwd_context.verify(_bcrypt_input(plain), hashed)
    except Exception:
        logger.warning("SECURITY password_verification_failed")
        return False


async def hash_password_async(password: str) -> str:
    """bcrypt prend ~0,25 s : exécuté hors de la boucle pour ne pas bloquer les autres requêtes."""
    return await asyncio.get_running_loop().run_in_executor(None, hash_password, password)


async def verify_password_async(plain: str, hashed: str) -> bool:
    return await asyncio.get_running_loop().run_in_executor(None, verify_password, plain, hashed)


# =========================================================
# ⏱ UTILS
# =========================================================

def _now():
    return datetime.now(timezone.utc)


# =========================================================
# 🔑 JWT CREATION
# =========================================================

def create_access_token(data: dict) -> str:
    now = _now()

    payload = {
        "jti": str(uuid.uuid4()),
        "sub": str(data["sub"]),
        "role": data.get("role"),
        "email": data.get("email"),
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.ACCESS_TOKEN_TTL)).timestamp()),
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
    }

    logger.info(
        f"AUDIT access_token_created user_id={data['sub']} role={data.get('role')}"
    )

    return jwt.encode(
        payload,
        settings.JWT_SECRET,
        algorithm=settings.ALGORITHM
    )


def create_refresh_token(data: dict) -> str:
    now = _now()

    payload = {
        "jti": str(uuid.uuid4()),
        "sub": str(data["sub"]),
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.REFRESH_TOKEN_TTL)).timestamp()),
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
    }

    logger.info(f"AUDIT refresh_token_created user_id={data['sub']}")

    return jwt.encode(
        payload,
        settings.JWT_SECRET,
        algorithm=settings.ALGORITHM
    )


# =========================================================
# 🔍 JWT VALIDATION
# =========================================================

def decode_token(token: str, expected_type: str = "access") -> dict:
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
                detail="Connectez-vous pour continuer."
            )

        return payload

    except ExpiredSignatureError:
        logger.warning("SECURITY token_expired")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Votre session a expiré. Reconnectez-vous."
        )

    except JWTError:
        logger.warning("SECURITY invalid_token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connectez-vous pour continuer."
        )
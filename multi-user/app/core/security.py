# app/core/security.py

import asyncio
from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from jose import jwt, JWTError, ExpiredSignatureError
from passlib.context import CryptContext
import uuid

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("security")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


# =========================================================
# 🔐 PASSWORD UTILS
# =========================================================

def hash_password(password: str) -> str:
    """
    Hash sécurisé avec bcrypt (limite 72 bytes)
    """
    if len(password.encode("utf-8")) > 72:
        logger.warning("SECURITY password_too_long")
        raise ValueError("Password too long (max 72 bytes)")

    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    """
    Vérifie un mot de passe (version synchrone — réservée aux scripts non-async).
    """
    try:
        return pwd_context.verify(plain, hashed)
    except Exception:
        logger.warning("SECURITY password_verification_failed")
        return False


async def verify_password_async(plain: str, hashed: str) -> bool:
    """
    Vérifie un mot de passe sans bloquer l'event loop.
    bcrypt est une opération CPU-intense (≈100ms) : on la délègue à un thread
    via run_in_executor pour préserver la réactivité de l'API sous charge.
    """
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, verify_password, plain, hashed)


async def hash_password_async(password: str) -> str:
    """
    Hash un mot de passe sans bloquer l'event loop (même principe que ci-dessus).
    """
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, hash_password, password)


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
                detail="Unauthorized"
            )

        return payload

    except ExpiredSignatureError:
        logger.warning("SECURITY token_expired")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired"
        )

    except JWTError:
        logger.warning("SECURITY invalid_token")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized"
        )
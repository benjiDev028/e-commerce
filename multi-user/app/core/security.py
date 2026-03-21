# app/core/security.py

from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status, Depends
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError, ExpiredSignatureError
from passlib.context import CryptContext
import uuid

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("security")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/v1/auth/login")


# -------------------------
# Password utils
# -------------------------

def hash_password(password: str) -> str:
    """
    Hash sécurisé avec bcrypt
    """
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Password too long (max 72 bytes)")
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    """
    Vérifie un mot de passe
    """
    try:
        return pwd_context.verify(plain, hashed)
    except Exception:
        return False


# -------------------------
# Utils
# -------------------------

def _now():
    return datetime.now(timezone.utc)


# -------------------------
# JWT creation
# -------------------------

def create_access_token(data: dict) -> str:
    now = _now()

    payload = {
        "jti": str(uuid.uuid4()),  # unique token id
        "sub": str(data["sub"]),
        "role": data.get("role"),
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.ACCESS_TOKEN_TTL)).timestamp()),
        "iss": settings.JWT_ISSUER,
        "aud": settings.JWT_AUDIENCE,
    }

    logger.info(f"Access token créé pour user={data['sub']} role={data.get('role')}")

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

    logger.info(f"Refresh token créé pour user={data['sub']}")

    return jwt.encode(
        payload,
        settings.JWT_SECRET,
        algorithm=settings.ALGORITHM
    )


# -------------------------
# JWT decode & validation
# -------------------------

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
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token type"
            )

        return payload

    except ExpiredSignatureError:
        logger.warning("Token expiré")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired"
        )

    except JWTError:
        logger.warning("Token invalide")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized"
        )


# -------------------------
# FastAPI dependencies
# -------------------------

def get_current_user_payload(token: str = Depends(oauth2_scheme)):
    """
    Récupère le payload utilisateur depuis le token
    """
    return decode_token(token, expected_type="access")


def require_roles(*allowed_roles):
    """
    RBAC : vérifie les rôles autorisés
    """
    def checker(payload=Depends(get_current_user_payload)):
        if payload.get("role") not in allowed_roles:
            logger.warning(f"Accès refusé : rôle={payload.get('role')}")
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions"
            )
        return payload

    return checker
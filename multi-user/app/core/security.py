from datetime import datetime, timedelta
from passlib.context import CryptContext
from jose import JWTError, jwt
from app.core.config import settings

# ----------------------
# Password hashing
# ----------------------
pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)


# ----------------------
# Password Utilities
# ----------------------
def hash_password(password: str) -> str:
    """
    Hash a plain password using bcrypt.
    """
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verify a plain password against a hashed password.
    """
    return pwd_context.verify(plain_password, hashed_password)


# ----------------------
# JWT Token Utilities
# ----------------------
def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    """
    Create an access JWT token.
    """
    to_encode = data.copy()
    expire = datetime.utcnow() + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_TTL)
    )
    to_encode.update({
        "exp": expire,
        "type": "access",
        "iss": settings.JWT_ISSUER
    })
    encoded_jwt = jwt.encode(
        to_encode,
        settings.JWT_SECRET,
        algorithm=settings.ALGORITHM
    )
    return encoded_jwt


def create_refresh_token(data: dict, expires_delta: timedelta | None = None) -> str:
    """
    Create a refresh JWT token.
    """
    to_encode = data.copy()
    expire = datetime.utcnow() + (
        expires_delta or timedelta(minutes=settings.REFRESH_TOKEN_TTL)
    )
    to_encode.update({
        "exp": expire,
        "type": "refresh",
        "iss": settings.JWT_ISSUER
    })
    encoded_jwt = jwt.encode(
        to_encode,
        settings.JWT_SECRET,
        algorithm=settings.ALGORITHM
    )
    return encoded_jwt


def decode_token(token: str) -> dict | None:
    """
    Decode a JWT token and return the payload.
    Returns None if the token is invalid or expired.
    """
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET,
            algorithms=[settings.ALGORITHM]
        )
        return payload
    except JWTError:
        return None
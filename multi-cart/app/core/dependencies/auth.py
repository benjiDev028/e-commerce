from fastapi import Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from uuid import UUID

from app.core.security import decode_access_token
from app.core.token_revocation import is_revoked
from app.core.logging import logger

bearer_scheme = HTTPBearer(auto_error=False)


async def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> UUID | None:
    """
    Extract user_id from JWT token if present, else return None (guest).
    Used for endpoints that accept both authenticated and guest users.
    """
    if not credentials or credentials.scheme.lower() != "bearer":
        return None

    token = credentials.credentials
    payload = decode_access_token(token)

    if not payload:
        logger.warning("Invalid or expired JWT token")
        return None
    if await is_revoked(payload):
        logger.warning("SECURITY revoked_token_rejected")
        return None

    user_id_raw = payload.get("sub")
    if not user_id_raw:
        logger.warning("Missing 'sub' in JWT payload")
        return None

    try:
        return UUID(user_id_raw)
    except (ValueError, TypeError):
        logger.warning(f"Invalid user_id format in token: {user_id_raw}")
        return None

import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.logging import get_logger
from app.core.security import decode_bearer_token
from app.core.token_revocation import is_revoked

logger = get_logger("auth_middleware")


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request.state.user = None
        request.state.service = None
        user_id = None

        auth = request.headers.get("Authorization")
        if auth and auth.startswith("Bearer "):
            token = auth.split(" ", 1)[1]
            payload = decode_bearer_token(token)
            if payload and payload.get("_actor_type") == "user" and await is_revoked(payload):
                logger.warning("SECURITY revoked_token_rejected")
                payload = None
            if payload:
                if payload.get("_actor_type") == "service":
                    user_id = payload.get("sub")
                    request.state.service = {
                        "service": payload.get("sub"),
                        "scopes": payload.get("scopes", []),
                    }
                else:
                    user_id = payload.get("sub")
                    request.state.user = {
                        "user_id": user_id,
                        "role": payload.get("role"),
                        "email": payload.get("email"),
                        "tenant_id": payload.get("tenant_id") or request.headers.get("X-Tenant-Id"),
                    }
                request.state.token = token

        start = time.time()
        response = await call_next(request)
        duration = round((time.time() - start) * 1000, 2)
        logger.info(
            f"{request.method} {request.url.path} "
            f"user={user_id or 'anonymous'} "
            f"status={response.status_code} "
            f"time={duration}ms"
        )
        return response

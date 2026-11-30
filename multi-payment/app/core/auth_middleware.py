import time

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.security import decode_token
from app.core.token_revocation import is_revoked
from app.core.logging import get_logger

logger = get_logger("auth_middleware")


class AuthLoggingMiddleware(BaseHTTPMiddleware):
    """
    Middleware global :
    - Attache user au request.state (si token valide)
    - Ne bloque JAMAIS la requête (auth gérée dans les dépendances)
    - Log toutes les requêtes (audit + perf)
    """

    async def dispatch(self, request: Request, call_next):
        auth = request.headers.get("Authorization")
        user_id = None

        request.state.user = None
        request.state.token = None

        if auth and auth.startswith("Bearer "):
            token = auth.split(" ", 1)[1]
            try:
                payload = decode_token(token, expected_type="access")
                if await is_revoked(payload):
                    raise ValueError("revoked token")
                user_id = payload.get("sub")
                request.state.token = token
                request.state.user = {
                    "user_id": user_id,
                    "role": payload.get("role"),
                    "email": payload.get("email"),
                    "jti": payload.get("jti"),
                }
            except Exception as e:
                logger.debug(f"SECURITY invalid_token middleware: {e}")

        start = time.time()

        try:
            response = await call_next(request)
        except Exception as e:
            duration = round((time.time() - start) * 1000, 2)
            logger.error(
                f"ERROR {request.method} {request.url.path} "
                f"user={user_id or 'anonymous'} "
                f"time={duration}ms error={str(e)}"
            )
            raise

        duration = round((time.time() - start) * 1000, 2)
        logger.info(
            f"{request.method} {request.url.path} "
            f"user={user_id or 'anonymous'} "
            f"status={response.status_code} "
            f"time={duration}ms"
        )

        return response

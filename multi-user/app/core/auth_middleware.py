# app/core/auth_middleware.py

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
import time

from app.core.security import decode_token
from app.core.logging import get_logger

logger = get_logger("auth_middleware")


class AuthLoggingMiddleware(BaseHTTPMiddleware):
    """
    Middleware qui :
    - Log chaque requête
    - Attache le user au request.state si token valide
    """

    async def dispatch(self, request: Request, call_next):
        auth = request.headers.get("Authorization")
        user_id = None

        if auth and auth.startswith("Bearer "):
            token = auth.split(" ", 1)[1]

            try:
                payload = decode_token(token, expected_type="access")
                user_id = payload.get("sub")

                # 🔥 Attacher user au request
                request.state.user = payload

            except Exception as e:
                logger.debug(f"Token invalide dans middleware: {e}")

        #  mesurer temps de réponse
        start = time.time()
        response = await call_next(request)
        duration = round((time.time() - start) * 1000, 2)

        logger.info(
            f"{request.method} {request.url.path} "
            f"user={user_id} status={response.status_code} time={duration}ms"
        )

        return response
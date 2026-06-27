from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
import time

from app.core.security import decode_token
from app.core.redis_client import is_token_blacklisted
from app.core.logging import get_logger

logger = get_logger("auth_middleware")


class AuthLoggingMiddleware(BaseHTTPMiddleware):
    """
    Middleware global :
    - Attache user au request.state (si token valide)
    - Ne bloque JAMAIS la requête (auth gérée ailleurs)
    - Log toutes les requêtes (audit + perf)
    """

    async def dispatch(self, request: Request, call_next):

        auth = request.headers.get("Authorization")
        user_id = None

        # 🔥 Toujours défini pour éviter les crashes
        request.state.user = None

        # =====================================================
        # 🔐 TOKEN PARSING (NON BLOQUANT)
        # =====================================================
        if auth and auth.startswith("Bearer "):
            token = auth.split(" ", 1)[1]

            try:
                payload = decode_token(token, expected_type="access")

                jti = payload.get("jti")

                if jti and await is_token_blacklisted(jti):
                    logger.warning("SECURITY blacklisted_token_rejected")
                else:
                    user_id = payload.get("sub")
                    request.state.user = {
                        "user_id": user_id,
                        "role": payload.get("role"),
                        "email": payload.get("email"),
                        "jti": jti,
                    }

            except Exception as e:
                # ❗ volontairement silencieux (pas de blocage)
                logger.debug(f"SECURITY invalid_token middleware: {e}")

        # =====================================================
        # ⏱ PERFORMANCE TRACKING
        # =====================================================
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

        # =====================================================
        # 📊 LOG FINAL (AUDIT)
        # =====================================================
        logger.info(
            f"{request.method} {request.url.path} "
            f"user={user_id or 'anonymous'} "
            f"status={response.status_code} "
            f"time={duration}ms"
        )

        return response
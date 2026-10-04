"""Vérification des ID tokens « Sign in with Google » (Google Identity Services).

Le frontend obtient un ID token (JWT RS256 signé par Google) et nous l'envoie ;
on vérifie ici signature, audience (notre Client ID), émetteur et expiration.
Les certificats publics de Google sont récupérés en async et mis en cache
selon leur Cache-Control (ils tournent environ une fois par jour).
"""
import asyncio
import re
import time

import httpx
from google.auth import exceptions as google_exceptions
from google.auth import jwt as google_jwt

from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger("google_auth")

GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v1/certs"
GOOGLE_ISSUERS = ("accounts.google.com", "https://accounts.google.com")
_DEFAULT_CERTS_TTL = 3600

_certs: dict[str, str] = {}
_certs_expiry: float = 0.0
_certs_lock = asyncio.Lock()


class GoogleTokenError(Exception):
    """ID token Google invalide (signature, audience, émetteur, expiration…)."""


async def _get_certs(force: bool = False) -> dict[str, str]:
    global _certs, _certs_expiry
    if not force and _certs and time.time() < _certs_expiry:
        return _certs
    async with _certs_lock:
        if not force and _certs and time.time() < _certs_expiry:
            return _certs
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(GOOGLE_CERTS_URL)
            resp.raise_for_status()
        except httpx.HTTPError as exc:
            logger.error(f"Google certs indisponibles: {exc}")
            raise GoogleTokenError("Google certs unavailable") from exc
        match = re.search(r"max-age=(\d+)", resp.headers.get("cache-control", ""))
        _certs = resp.json()
        _certs_expiry = time.time() + (int(match.group(1)) if match else _DEFAULT_CERTS_TTL)
        return _certs


def decode_google_id_token(
    token: str, certs: dict[str, str], client_id: str, clock_skew: int = 10,
) -> dict:
    """Vérifie un ID token avec les certificats fournis (pur, testable)."""
    try:
        claims = google_jwt.decode(
            token, certs=certs, audience=client_id, clock_skew_in_seconds=clock_skew,
        )
    except (ValueError, google_exceptions.GoogleAuthError) as exc:
        raise GoogleTokenError(str(exc)) from exc
    if claims.get("iss") not in GOOGLE_ISSUERS:
        raise GoogleTokenError("Invalid issuer")
    if not claims.get("sub") or not claims.get("email"):
        raise GoogleTokenError("Missing sub/email")
    return claims


async def verify_google_id_token(token: str) -> dict:
    """Retourne les claims d'un ID token Google valide, lève GoogleTokenError sinon."""
    if not settings.GOOGLE_CLIENT_ID:
        raise GoogleTokenError("GOOGLE_CLIENT_ID not configured")
    certs = await _get_certs()
    try:
        return decode_google_id_token(
            token, certs, settings.GOOGLE_CLIENT_ID, settings.GOOGLE_CLOCK_SKEW_SECONDS,
        )
    except GoogleTokenError as exc:
        # Rotation des clés Google : un `kid` inconnu → on recharge une fois.
        if "Certificate for key id" not in str(exc):
            raise
        certs = await _get_certs(force=True)
        return decode_google_id_token(
            token, certs, settings.GOOGLE_CLIENT_ID, settings.GOOGLE_CLOCK_SKEW_SECONDS,
        )

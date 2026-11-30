"""Lien de désinscription des relances : signé, sans connexion requise."""
import hashlib
import hmac
from uuid import UUID

from app.core.config import settings


def unsubscribe_token(user_id: UUID) -> str:
    msg = f"unsubscribe:{user_id}".encode()
    return hmac.new(settings.JWT_SECRET.encode(), msg, hashlib.sha256).hexdigest()[:32]


def is_valid_unsubscribe_token(user_id: UUID, token: str) -> bool:
    return hmac.compare_digest(unsubscribe_token(user_id), token or "")


def unsubscribe_path(user_id: UUID) -> str:
    """Chemin relatif : le service notification le préfixe par {{site_url}}."""
    return f"/unsubscribe?uid={user_id}&token={unsubscribe_token(user_id)}"

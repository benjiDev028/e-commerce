"""
Seed script — crée un compte admin par défaut.
Usage: python seed.py
"""
import asyncio
import os
import secrets
import string
import sys

# Permet d'importer les modules app depuis ce répertoire
sys.path.insert(0, os.path.dirname(__file__))

from sqlalchemy import select
from app.db.database import async_session
from app.db.models.user import User, UserRole
from app.core.security import hash_password

ADMIN_EMAIL = os.getenv("SEED_ADMIN_EMAIL", "").strip()

_EXPLICIT_PASSWORD = os.getenv("SEED_ADMIN_PASSWORD", "").strip()
_ENV = os.getenv("ENV", "development").lower()

if not _EXPLICIT_PASSWORD:
    if _ENV in ("production", "prod"):
        raise SystemExit(
            "[seed] ERREUR: SEED_ADMIN_PASSWORD est obligatoire en production."
            " Refus de créer un compte admin avec un mot de passe faible."
        )
    # Hors prod : mot de passe fort généré aléatoirement (jamais un default connu).
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
    ADMIN_PASSWORD = "".join(secrets.choice(alphabet) for _ in range(24))
    print(
        f"[seed] Pas de SEED_ADMIN_PASSWORD fourni — mot de passe généré : {ADMIN_PASSWORD}\n"
        "      À changer immédiatement après le premier login.",
        flush=True,
    )
else:
    ADMIN_PASSWORD = _EXPLICIT_PASSWORD

if not ADMIN_EMAIL:
    ADMIN_EMAIL = "admin@admin.com"
    print(
        "[seed] WARNING: SEED_ADMIN_EMAIL non défini — email par défaut 'admin@admin.com'."
        " Définis-le en production.",
        flush=True,
    )
ADMIN_FIRST_NAME = "Admin"
ADMIN_LAST_NAME = "System"


async def seed():
    async with async_session() as session:
        # Vérifie si l'admin existe déjà
        result = await session.execute(
            select(User).where(User.email == ADMIN_EMAIL)
        )
        existing = result.scalar_one_or_none()

        if existing:
            print(f"[seed] Admin déjà existant : {ADMIN_EMAIL}")
            return

        admin = User(
            email=ADMIN_EMAIL,
            password_hash=hash_password(ADMIN_PASSWORD),
            role=UserRole.admin,
            is_active=True,
            email_verified=True,
            first_name=ADMIN_FIRST_NAME,
            last_name=ADMIN_LAST_NAME,
        )

        session.add(admin)
        await session.commit()
        print(f"[seed] Compte admin créé : {ADMIN_EMAIL}")


if __name__ == "__main__":
    asyncio.run(seed())

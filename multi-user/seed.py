"""
Seed script — crée un compte admin par défaut.
Usage: python seed.py
"""
import asyncio
import os
import sys

# Permet d'importer les modules app depuis ce répertoire
sys.path.insert(0, os.path.dirname(__file__))

from sqlalchemy import select
from app.db.database import async_session
from app.db.models.user import User, UserRole
from app.core.security import hash_password

ADMIN_EMAIL = os.getenv("SEED_ADMIN_EMAIL", "admin@admin.com")
ADMIN_PASSWORD = os.getenv("SEED_ADMIN_PASSWORD", "Admin1234!")

if not os.getenv("SEED_ADMIN_PASSWORD"):
    print("[seed] WARNING: using default admin password — set SEED_ADMIN_PASSWORD in production", flush=True)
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

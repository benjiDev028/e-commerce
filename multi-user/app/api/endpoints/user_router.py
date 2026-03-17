# app/api/v1/user_router.py
import logging
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi.security import OAuth2PasswordRequestForm

from app.db.schemas.user import UserCreate, UserRead
from app.services.user_service import UserService
from app.db.database import get_db
from app.core.security import verify_password, create_access_token, create_refresh_token

router = APIRouter()
logger = logging.getLogger("user_api")

# -------------------------
# Signup Endpoint
# -------------------------
@router.post("/signup", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def signup(user_data: UserCreate, db: AsyncSession = Depends(get_db)):
    """
    Endpoint pour créer un nouvel utilisateur.
    - Vérifie si l'email est déjà utilisé
    - Hache le mot de passe
    - Retourne l'utilisateur sans le password_hash
    """
    service = UserService(db)

    try:
        created_user = await service.create_user(user_data)
        logger.info(f"Utilisateur créé: {created_user.email}")
        return created_user
    except ValueError as ve:
        logger.warning(f"Échec création utilisateur {user_data.email}: {ve}")
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.error(f"Erreur inattendue lors de la création de {user_data.email}: {e}")
        raise HTTPException(status_code=500, detail="Internal server error")


# -------------------------
# Login Endpoint
# -------------------------
@router.post("/login")
async def login(form_data: OAuth2PasswordRequestForm = Depends(), db: AsyncSession = Depends(get_db)):
    """
    Endpoint pour authentifier un utilisateur.
    - Vérifie que l'utilisateur existe
    - Vérifie le mot de passe
    - Retourne un access token et refresh token JWT
    """
    service = UserService(db)
    user = await service.repo.get_by_email(form_data.username)

    if not user:
        logger.warning(f"Login échoué: utilisateur non trouvé {form_data.username}")
        raise HTTPException(status_code=401, detail="Invalid credentials")

    if not verify_password(form_data.password, user.password_hash):
        logger.warning(f"Login échoué: mot de passe incorrect pour {form_data.username}")
        raise HTTPException(status_code=401, detail="Invalid credentials")

    access_token = create_access_token({"sub": str(user.id), "role": user.role.value})
    refresh_token = create_refresh_token({"sub": str(user.id)})

    logger.info(f"Utilisateur connecté: {user.email}")
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": UserRead.from_orm(user)
    }
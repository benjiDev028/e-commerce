from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from sqlalchemy.exc import SQLAlchemyError, IntegrityError

from app.db.models.email_verification import EmailVerification
from app.core.logging import get_logger

logger = get_logger("email_verification_repository")


class EmailVerificationRepository:

    def __init__(self, db: AsyncSession):
        self.db = db

    # -------------------------
    # GET BY EMAIL + CODE
    # -------------------------
    async def get(self, email: str, code: str) -> EmailVerification | None:
        try:
            stmt = select(EmailVerification).where(
                EmailVerification.email == email,
                EmailVerification.code == code
            )
            result = await self.db.execute(stmt)
            verification = result.scalar_one_or_none()

            masked = f"***{email[-4:]}"
            logger.debug(f"Verification lookup email={masked} -> {'found' if verification else 'not found'}")

            return verification

        except SQLAlchemyError as e:
            logger.error(f"Error get verification: {e}")
            raise RuntimeError("Database error while fetching verification code") from e

    # -------------------------
    # GET BY USER + CODE (changement d'email : l'email n'est pas encore celui du compte)
    # -------------------------
    async def get_by_user_and_code(self, user_id, code: str) -> EmailVerification | None:
        try:
            stmt = select(EmailVerification).where(
                EmailVerification.user_id == user_id,
                EmailVerification.code == code,
            )
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()

        except SQLAlchemyError as e:
            logger.error(f"Error get verification by user: {e}")
            raise RuntimeError("Database error while fetching verification code") from e

    # -------------------------
    # INVALIDATE STALE CHANGE-EMAIL REQUESTS
    # Évite qu'un ancien code (ré-envoyé après une faute de frappe sur la nouvelle
    # adresse) ne reste utilisable et n'applique la mauvaise adresse. Ne touche pas
    # aux codes de vérification de l'adresse ACTUELLE du compte (email == current_email).
    # -------------------------
    async def invalidate_pending_email_changes(self, user_id, current_email: str) -> None:
        try:
            await self.db.execute(
                update(EmailVerification)
                .where(
                    EmailVerification.user_id == user_id,
                    EmailVerification.is_used.is_(False),
                    EmailVerification.email != current_email,
                )
                .values(is_used=True)
            )
            await self.db.commit()
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error invalidate_pending_email_changes: {e}")
            raise RuntimeError("Database error while invalidating previous codes") from e

    # -------------------------
    # CREATE
    # -------------------------
    async def create(self, verification: EmailVerification) -> EmailVerification:
        try:
            self.db.add(verification)
            await self.db.commit()
            await self.db.refresh(verification)

            logger.info(f"Verification code created user_id={verification.user_id}")

            return verification

        except IntegrityError:
            await self.db.rollback()
            logger.warning("Duplicate verification attempt")
            raise RuntimeError("Verification already exists")

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error create verification: {e}")
            raise RuntimeError("Database error while creating verification") from e

    # -------------------------
    # MARK AS USED
    # -------------------------
    async def mark_used(self, verification: EmailVerification) -> None:
        try:
            verification.is_used = True
            await self.db.commit()

            logger.info(f"Verification marked used email={verification.email}")

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Error mark used verification: {e}")
            raise RuntimeError("Database error while updating verification") from e
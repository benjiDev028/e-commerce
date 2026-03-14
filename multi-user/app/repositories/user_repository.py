from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.models.user import User


class UserRepository:

    async def get_user_by_id(
        self,
        db: AsyncSession,
        user_id: str
    ):

        result = await db.execute(
            select(User).where(User.id == user_id)
        )

        return result.scalar_one_or_none()
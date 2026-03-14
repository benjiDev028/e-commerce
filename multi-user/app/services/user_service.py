from sqlalchemy.ext.asyncio import AsyncSession


class UserService:

    async def get_user(self, db: AsyncSession, user_id: str):

        # logique async ici
        pass
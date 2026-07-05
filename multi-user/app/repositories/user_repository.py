# app/repositories/user_repository.py

from uuid import UUID
from datetime import datetime, timezone, timedelta
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete, func, text
from sqlalchemy.exc import SQLAlchemyError, IntegrityError
from app.db.models.user import User, UserRole
from app.core.logging import get_logger

logger = get_logger("user_repository")


class UserRepository:
    """
    Repository pour gérer les interactions avec la table users.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # -------------------------
    # GET BY EMAIL
    # -------------------------
    async def get_by_email(self, email: str) -> User | None:
        try:
            stmt = select(User).where(User.email == email)
            result = await self.db.execute(stmt)
            user = result.scalar_one_or_none()

            masked = f"***{email[-4:]}" if len(email) >= 4 else "***"
            logger.debug(f"Recherche user email={masked} -> {'trouvé' if user else 'non trouvé'}")

            return user

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_email: {e}")
            raise RuntimeError("Database error while fetching user by email") from e

    # -------------------------
    # GET BY ID
    # -------------------------
    async def get_by_id(self, user_id: UUID) -> User | None:
        try:
            stmt = select(User).where(User.id == user_id)
            result = await self.db.execute(stmt)
            return result.scalar_one_or_none()

        except SQLAlchemyError as e:
            logger.error(f"Erreur get_by_id: {e}")
            raise RuntimeError("Database error while fetching user by id") from e

    # -------------------------
    # CREATE USER
    # -------------------------
    async def create(self, user: User) -> User:
        try:
            self.db.add(user)
            await self.db.commit()
            await self.db.refresh(user)

            logger.info(f"Utilisateur créé id={user.id}")

            return user

        except IntegrityError:
            await self.db.rollback()
            logger.warning("Tentative de création avec email déjà existant")
            raise RuntimeError("User already exists")

        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur create user: {e}")
            raise RuntimeError("Database error while creating user") from e
        
        # -------------------------
    # GET ALL USERS
    # -------------------------
    async def get_all(
        self,
        limit: int = 50,
        offset: int = 0,
        role: str | None = None,
        search: str | None = None,
    ) -> tuple[list[User], int]:
        try:
            filters = []
            if role:
                filters.append(User.role == UserRole(role))
            if search:
                q = f"%{search.lower()}%"
                from sqlalchemy import or_, func as sqlfunc
                filters.append(
                    or_(
                        sqlfunc.lower(User.email).like(q),
                        sqlfunc.lower(User.first_name).like(q),
                        sqlfunc.lower(User.last_name).like(q),
                    )
                )

            count_stmt = select(func.count()).select_from(User)
            if filters:
                from sqlalchemy import and_
                count_stmt = count_stmt.where(and_(*filters))
            count_result = await self.db.execute(count_stmt)
            total = count_result.scalar()

            stmt = select(User).order_by(User.created_at.desc()).limit(limit).offset(offset)
            if filters:
                from sqlalchemy import and_
                stmt = stmt.where(and_(*filters))
            result = await self.db.execute(stmt)
            return list(result.scalars().all()), total
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_all: {e}")
            raise RuntimeError("Database error while fetching all users") from e

    # -------------------------
    # DELETE USER
    # -------------------------
    async def delete(self, user_id: UUID) -> bool:
        try:
            stmt = delete(User).where(User.id == user_id)
            result = await self.db.execute(stmt)
            await self.db.commit()
            return result.rowcount > 0
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur delete user: {e}")
            raise RuntimeError("Database error while deleting user") from e

    # -------------------------
    # STATS (admin)
    # -------------------------
    async def get_stats(self) -> dict:
        try:
            total_result = await self.db.execute(select(func.count()).select_from(User))
            total = total_result.scalar()

            role_result = await self.db.execute(
                select(User.role, func.count().label("cnt")).group_by(User.role)
            )
            by_role = {row.role.value: row.cnt for row in role_result.all()}

            six_months_ago = (datetime.now(timezone.utc).replace(day=1) - timedelta(days=150)).replace(day=1)
            monthly_result = await self.db.execute(
                select(
                    func.date_trunc("month", User.created_at).label("month"),
                    User.role,
                    func.count().label("cnt"),
                )
                .where(User.created_at >= six_months_ago)
                .group_by(text("1"), User.role)
                .order_by(text("1"))
            )
            months_map: dict[str, dict] = {}
            for row in monthly_result.all():
                key = row.month.strftime("%b")
                if key not in months_map:
                    months_map[key] = {"month": key, "customers": 0, "owners": 0}
                if row.role.value == "customer":
                    months_map[key]["customers"] = row.cnt
                elif row.role.value == "owner":
                    months_map[key]["owners"] = row.cnt

            return {
                "total": total,
                "customers": by_role.get("customer", 0),
                "owners": by_role.get("owner", 0),
                "admins": by_role.get("admin", 0),
                "new_users_per_month": list(months_map.values()),
            }
        except SQLAlchemyError as e:
            logger.error(f"Erreur get_stats: {e}")
            raise RuntimeError("Database error while fetching stats") from e

    # -------------------------
    # UPDATE USER
    # -------------------------
    async def update(self, user: User) -> User:
        try:
            await self.db.commit()
            await self.db.refresh(user)
            logger.info(f"Utilisateur mis à jour id={user.id}")
            return user
        except SQLAlchemyError as e:
            await self.db.rollback()
            logger.error(f"Erreur update user: {e}")
            raise RuntimeError("Database error while updating user") from e
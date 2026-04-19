import json
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.category import Category
from app.db.schemas.category import CategoryAttributeRead, CategoryRead, CategoryTreeNode
from app.repositories.category_repository import CategoryRepository
from app.core.cache import get_redis
from app.core.logging import get_logger

logger = get_logger("category_service")

CACHE_TTL = 3600  # 1h
CACHE_KEY_FLAT = "categories:flat"
CACHE_KEY_TREE = "categories:tree"


class CategoryService:
    def __init__(self, db: AsyncSession):
        self.repo = CategoryRepository(db)

    async def get_categories(self, tree: bool) -> list:
        cache_key = CACHE_KEY_TREE if tree else CACHE_KEY_FLAT
        redis = await get_redis()

        if redis:
            cached = await redis.get(cache_key)
            if cached:
                logger.info(f"Cache hit key={cache_key}")
                return json.loads(cached)

        logger.info(f"Cache miss key={cache_key} — querying DB")
        categories = await self.repo.get_all_active()

        if tree:
            result = [n.model_dump(mode="json") for n in self._build_tree(categories)]
        else:
            result = [CategoryRead.model_validate(c).model_dump(mode="json") for c in categories]

        if redis:
            await redis.set(cache_key, json.dumps(result), ex=CACHE_TTL)

        return result

    async def get_attributes(self, category_id: uuid.UUID) -> list[CategoryAttributeRead]:
        attrs = await self.repo.get_attributes(category_id)
        if not attrs:
            # Héritage : si la sous-catégorie n'a pas ses propres attributs,
            # on utilise ceux de la catégorie parente
            cat = await self.repo.get_by_id(category_id)
            if cat and cat.parent_id:
                attrs = await self.repo.get_attributes(cat.parent_id)
        return [CategoryAttributeRead.model_validate(a) for a in attrs]

    @staticmethod
    def _build_tree(categories: list[Category]) -> list[CategoryTreeNode]:
        nodes: dict = {c.id: CategoryTreeNode.model_validate(c) for c in categories}
        roots: list[CategoryTreeNode] = []

        for node in nodes.values():
            if node.parent_id is None:
                roots.append(node)
            elif node.parent_id in nodes:
                nodes[node.parent_id].children.append(node)

        return roots

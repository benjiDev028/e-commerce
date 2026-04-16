from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.product import Product
from app.db.schemas.product import ProductCreate, ProductRead
from app.repositories.product_repository import ProductRepository
from app.core.clients.tenant_client import get_tenant_for_owner
from app.core.logging import get_logger

logger = get_logger("product_service")


class ProductService:
    def __init__(self, db: AsyncSession):
        self.repo = ProductRepository(db)

    async def create_product(self, data: ProductCreate, bearer_token: str) -> ProductRead:
        tenant = await get_tenant_for_owner(bearer_token)
        tenant_id: int = tenant["id"]
        tenant_status: str = tenant["status"]

        logger.info(f"create_product tenant_id={tenant_id} status={tenant_status}")

        if tenant_status != "active":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Tenant is not active",
            )

        category = await self.repo.get_active_category(data.category_id)
        if not category:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Category not found or inactive",
            )

        product = Product(
            tenant_id=tenant_id,
            category_id=data.category_id,
            title=data.title.strip(),
            description=data.description,
            price=data.price,
            currency=data.currency,
            stock=data.stock,
            status=data.status,
        )

        try:
            created = await self.repo.create(product)
        except (ValueError, RuntimeError) as e:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=str(e),
            )

        return ProductRead.model_validate(created)

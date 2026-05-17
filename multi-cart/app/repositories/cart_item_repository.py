from sqlalchemy.orm import Session

from app.db.models.cart_item import CartItem


class CartItemRepository:
    def __init__(self, db: Session):
        self.db = db

    def add(self, cart_item: CartItem) -> CartItem:
        self.db.add(cart_item)
        self.db.commit()
        self.db.refresh(cart_item)
        return cart_item

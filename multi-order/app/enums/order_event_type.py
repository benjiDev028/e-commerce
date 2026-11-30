from enum import Enum


class OrderEventType(str, Enum):
    CREATED = "CREATED"
    PAID = "PAID"            # paiement reçu (la boutique doit encore confirmer)
    CONFIRMED = "CONFIRMED"
    SHIPPED = "SHIPPED"
    DELIVERED = "DELIVERED"
    CANCELLED = "CANCELLED"

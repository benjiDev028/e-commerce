from enum import Enum


class ProductStatus(str, Enum):
    active = "ACTIVE"
    inactive = "INACTIVE"
    deleted = "DELETED"

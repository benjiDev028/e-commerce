from enum import Enum


class UserRole(str, Enum):
    customer = "customer"
    owner = "owner"
    admin = "admin"

import enum

class UserRole(str, enum.Enum):
    customer = "customer"
    owner = "owner"
    admin = "admin"
from enum import Enum


class AccountStatus(str, Enum):
    pending = "pending"
    active = "active"
    suspended = "suspended"
    deleted = "deleted"
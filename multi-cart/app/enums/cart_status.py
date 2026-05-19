from enum import Enum


class CartStatus(str, Enum):
    ACTIVE = "ACTIVE"
    MERGED = "MERGED"
    COMPLETED = "COMPLETED"
    CHECKED_OUT = "CHECKED_OUT"

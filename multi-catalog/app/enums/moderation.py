from enum import Enum


class ModerationTargetType(str, Enum):
    product = "product"
    category = "category"


class ModerationAction(str, Enum):
    deactivate = "DEACTIVATE"
    delete = "DELETE"
    restore = "RESTORE"

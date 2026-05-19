from enum import Enum


class OrderAction(str, Enum):
    CONFIRM = "CONFIRM"
    SHIP = "SHIP"
    DELIVER = "DELIVER"
    CANCEL = "CANCEL"

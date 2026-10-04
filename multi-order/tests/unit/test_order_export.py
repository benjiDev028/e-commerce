"""Export des commandes : libellés lisibles, délais calculés, articles détaillés."""
import io
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from openpyxl import load_workbook

from app.core.tabular_export import to_xlsx
from app.services.order_export_service import ORDER_COLUMNS, OrderExportService

CREATED = datetime(2026, 10, 4, 10, 0, tzinfo=timezone.utc)


def _order():
    return SimpleNamespace(
        created_at=CREATED, order_code="52DD41B6", tenant_id=5, tenant_name_snapshot="Atelier du Nord",
        status="DELIVERED", payment_timing="PAY_NOW", payment_method={"method": "card"}, payment_status="PAID",
        customer_snapshot={"first_name": "Marie", "last_name": "K.", "email": "marie@example.com"}, user_id=None,
        delivery_method="HOME", address_snapshot={"city": "Kinshasa"}, pickup_snapshot=None,
        subtotal=Decimal("130.00"), delivery_fee=Decimal("5.00"), total=Decimal("135.00"), currency="USD",
        cancellation_reason=None,
        items=[SimpleNamespace(product_id="p1", title_snapshot="Sac en cuir", qty=2,
                               unit_price_snapshot=Decimal("65.00"), line_total=Decimal("130.00"),
                               selected_attributes={"Couleur": "Cognac"})],
        events=[SimpleNamespace(event_type="CONFIRMED", created_at=CREATED + timedelta(hours=1)),
                SimpleNamespace(event_type="DELIVERED", created_at=CREATED + timedelta(hours=50))],
    )


@pytest.fixture
def service():
    svc = OrderExportService(db=None)
    svc._orders = AsyncMock(return_value=[_order()])
    return svc


@pytest.mark.asyncio
async def test_order_row_is_human_readable(service):
    [row] = await service.orders()
    assert (row["status"], row["payment_timing"], row["payment_method"], row["payment_status"]) == (
        "Livrée", "Paiement immédiat", "Carte", "Payée")
    assert row["guest"] == "Oui" and row["city"] == "Kinshasa" and row["items_count"] == 2
    assert row["hours_to_delivery"] == 50


@pytest.mark.asyncio
async def test_items_export_with_options(service):
    [item] = await service.items()
    assert item["product_name"] == "Sac en cuir" and item["options"] == "Couleur : Cognac"
    assert item["line_total"] == Decimal("130.00")


@pytest.mark.asyncio
async def test_orders_xlsx_opens(service):
    rows = await service.orders()
    ws = load_workbook(io.BytesIO(to_xlsx(ORDER_COLUMNS, rows, "Commandes")))["Commandes"]
    assert ws["B2"].value == "52DD41B6"

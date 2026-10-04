"""Exports financiers : CSV lisible dans Excel, Excel typé avec totaux."""
import io
from datetime import date, datetime, timezone
from decimal import Decimal

from openpyxl import load_workbook

from app.core.tabular_export import Column, export_response, to_csv, to_xlsx
from app.services.finance_export_service import TRANSACTION_COLUMNS, filename, period

COLUMNS = [
    Column("created_at", "Date", "datetime"),
    Column("tenant_name", "Boutique"),
    Column("gross_amount", "Montant brut", "money", total=True),
]
ROWS = [
    {"created_at": datetime(2026, 10, 4, 14, 30, tzinfo=timezone.utc), "tenant_name": "Élégance Africaine", "gross_amount": Decimal("135.00")},
    {"created_at": datetime(2026, 10, 5, 9, 0, tzinfo=timezone.utc), "tenant_name": "Atelier du Nord", "gross_amount": Decimal("64.50")},
]


def test_csv_has_bom_accents_and_plain_numbers():
    body = to_csv(COLUMNS, ROWS)
    assert body.startswith("﻿".encode("utf-8"))  # Excel lit les accents
    text = body.decode("utf-8-sig")
    assert text.splitlines()[0] == "Date,Boutique,Montant brut"
    assert "2026-10-04 14:30,Élégance Africaine,135.00" in text


def test_xlsx_typed_cells_and_total_row():
    wb = load_workbook(io.BytesIO(to_xlsx(COLUMNS, ROWS, "Transactions")))
    ws = wb["Transactions"]
    assert [c.value for c in ws[1]] == ["Date", "Boutique", "Montant brut"]
    assert ws["C2"].value == 135.0 and ws["C2"].number_format == "#,##0.00"
    assert isinstance(ws["A2"].value, datetime)
    assert ws["A4"].value == "Total" and ws["C4"].value == "=SUM(C2:C3)"
    assert ws.freeze_panes == "A2"


def test_empty_export_still_valid():
    wb = load_workbook(io.BytesIO(to_xlsx(TRANSACTION_COLUMNS, [], "Transactions")))
    assert wb.active.max_row == 1


def test_response_headers():
    resp = export_response("csv", "zariha-transactions-x", COLUMNS, ROWS, "T")
    assert resp.headers["content-disposition"] == 'attachment; filename="zariha-transactions-x.csv"'
    assert resp.media_type.startswith("text/csv")


def test_period_is_inclusive_and_filename():
    start, end = period(date(2026, 10, 1), date(2026, 10, 31))
    assert start.isoformat() == "2026-10-01T00:00:00+00:00"
    assert end.isoformat() == "2026-11-01T00:00:00+00:00"
    assert filename("payouts", date(2026, 10, 1), date(2026, 10, 31)) == "zariha-payouts-2026-10-01_2026-10-31"

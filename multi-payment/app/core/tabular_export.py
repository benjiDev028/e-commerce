"""Export de données tabulaires en CSV ou Excel (.xlsx), pour l'équipe.

- CSV : UTF-8 avec BOM (accents corrects à l'ouverture dans Excel), virgule,
  point décimal (Google Sheets / outils d'analyse).
- Excel : en-têtes figés, montants et dates typés, largeur des colonnes,
  ligne de total pour les colonnes monétaires.
"""
import csv
import io
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Iterable

from fastapi import HTTPException, status
from fastapi.responses import Response

MEDIA_TYPES = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


@dataclass(frozen=True)
class Column:
    key: str
    label: str
    kind: str = "text"   # text | money | int | pct | datetime
    total: bool = False  # ligne de total (Excel)


def _cell(value: Any, kind: str) -> Any:
    if value is None:
        return None
    if kind == "money":
        return float(Decimal(str(value)))
    if kind == "pct":
        return float(Decimal(str(value)))
    if kind == "int":
        return int(value)
    if kind == "datetime" and isinstance(value, datetime):
        return value.replace(tzinfo=None)
    return value


def _csv_value(value: Any, kind: str) -> str:
    if value is None:
        return ""
    if kind == "datetime" and isinstance(value, (datetime, date)):
        return value.strftime("%Y-%m-%d %H:%M") if isinstance(value, datetime) else value.isoformat()
    if kind == "money":
        return f"{Decimal(str(value)):.2f}"
    return str(value)


def to_csv(columns: list[Column], rows: Iterable[dict]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([c.label for c in columns])
    for row in rows:
        writer.writerow([_csv_value(row.get(c.key), c.kind) for c in columns])
    return ("﻿" + buf.getvalue()).encode("utf-8")


def to_xlsx(columns: list[Column], rows: Iterable[dict], sheet_title: str) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_title[:31]
    header_fill = PatternFill("solid", fgColor="1C1917")
    ws.append([c.label for c in columns])
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(vertical="center")
    ws.row_dimensions[1].height = 22

    count = 0
    for row in rows:
        ws.append([_cell(row.get(c.key), c.kind) for c in columns])
        count += 1

    formats = {"money": "#,##0.00", "pct": "0.00\" %\"", "int": "0", "datetime": "yyyy-mm-dd hh:mm"}
    for idx, col in enumerate(columns, start=1):
        letter = get_column_letter(idx)
        if col.kind in formats:
            for cell in ws[letter][1:]:
                cell.number_format = formats[col.kind]
        width = max([len(col.label)] + [len(_csv_value(c.value, col.kind)) for c in ws[letter][1:200]])
        ws.column_dimensions[letter].width = min(max(width + 2, 10), 48)

    if count and any(c.total for c in columns):
        total_row = count + 2
        ws.cell(row=total_row, column=1, value="Total").font = Font(bold=True)
        for idx, col in enumerate(columns, start=1):
            if col.total:
                letter = get_column_letter(idx)
                cell = ws.cell(row=total_row, column=idx, value=f"=SUM({letter}2:{letter}{count + 1})")
                cell.font = Font(bold=True)
                cell.number_format = formats.get(col.kind, "General")
                cell.border = Border(top=Side(style="thin"))

    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()


def export_response(fmt: str, filename: str, columns: list[Column], rows: list[dict], sheet_title: str) -> Response:
    if fmt not in MEDIA_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Format : csv ou xlsx")
    body = to_csv(columns, rows) if fmt == "csv" else to_xlsx(columns, rows, sheet_title)
    return Response(
        content=body,
        media_type=MEDIA_TYPES[fmt],
        headers={
            "Content-Disposition": f'attachment; filename="{filename}.{fmt}"',
            "Cache-Control": "no-store",
        },
    )

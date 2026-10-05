"""Statistiques de vente : définitions des KPI, séries, classements."""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from types import SimpleNamespace as N

from app.services.sales_analytics_service import build_summary

START = datetime(2026, 10, 1, tzinfo=timezone.utc)
END = START + timedelta(days=7)


def _order(day, total, status="DELIVERED", paid=True, method="card", timing="PAY_NOW", email="a@x.cd",
           city="kinshasa", items=None, delivered_after_h=None):
    created = START + timedelta(days=day, hours=10)
    events = [N(event_type="DELIVERED", created_at=created + timedelta(hours=delivered_after_h))] if delivered_after_h else []
    return N(created_at=created, total=Decimal(total), status=status, payment_status="PAID" if paid else "UNPAID",
             payment_timing=timing, payment_method={"method": method}, user_id=None,
             customer_snapshot={"email": email}, delivery_method="HOME", address_snapshot={"city": city},
             pickup_snapshot=None, currency="USD", events=events,
             items=items or [N(product_id="p1", title_snapshot="Sac", qty=1, line_total=Decimal(total))])


def test_kpis_follow_documented_definitions():
    current = [
        _order(0, "100", delivered_after_h=48),
        _order(1, "50", method="mobile_money", email="b@x.cd", delivered_after_h=24),
        _order(2, "30", paid=False, status="PENDING"),             # pas encore payée : hors CA
        _order(3, "80", status="CANCELLED"),                       # annulée : hors CA et hors commandes
        _order(4, "20", email="a@x.cd"),                           # client récurrent
    ]
    s = build_summary(current, [_order(0, "85")], START, END, 7)
    k = s["kpis"]
    assert k["revenue"] == Decimal("170") and k["paid_orders"] == 3
    assert k["orders"] == 4 and k["average_basket"] == Decimal("56.67")
    assert k["cancellation_rate"] == 20.0
    assert k["avg_delivery_hours"] == 36.0
    assert (k["customers"], k["repeat_customers"]) == (2, 1)
    assert k["awaiting_payment"] == 1
    assert s["previous"]["revenue"] == Decimal("85")


def test_daily_series_and_breakdowns():
    current = [_order(0, "100"), _order(0, "40", method="mobile_money", city="Lubumbashi"), _order(5, "60")]
    s = build_summary(current, [], START, END, 7)
    assert s["period"]["granularity"] == "day" and len(s["series"]) == 7
    assert s["series"][0] == {"date": "2026-10-01", "revenue": Decimal("140"), "orders": 2}
    assert [p["label"] for p in s["payment_methods"]] == ["Carte", "Mobile Money"]
    assert s["top_cities"][0] == {"label": "Kinshasa", "orders": 2}


def test_weekly_series_beyond_60_days():
    start = END - timedelta(days=90)
    s = build_summary([], [], start, END, 90)
    assert s["period"]["granularity"] == "week" and len(s["series"]) == 13


def test_top_products_ranked_by_revenue():
    items = [N(product_id="p1", title_snapshot="Sac", qty=1, line_total=Decimal("30")),
             N(product_id="p2", title_snapshot="Foulard", qty=3, line_total=Decimal("60"))]
    s = build_summary([_order(0, "90", items=items), _order(1, "10")], [], START, END, 7)
    assert [p["name"] for p in s["top_products"]] == ["Foulard", "Sac"]
    assert s["top_products"][1]["qty"] == 2

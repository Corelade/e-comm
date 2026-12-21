from datetime import timedelta
from django.db.models import Count, F, FloatField, Max, Sum
from django.db.models.functions import TruncDate
from django.utils.timezone import now

from .models import OrderItems


REVENUE = Sum(F("quantity") * F("price"), output_field=FloatField())


def build_report(business, days=30):
    "Sales figures for one store over the last `days` days"
    since = (now() - timedelta(days=days - 1)).date()
    items = OrderItems.objects.filter(
        product__business=business, order__time_placed__date__gte=since
    )

    totals = items.aggregate(
        revenue=REVENUE,
        orders=Count("order", distinct=True),
        units=Sum("quantity"),
        customers=Count("order__user", distinct=True),
    )
    revenue = round(totals["revenue"] or 0, 2)
    orders = totals["orders"]

    per_day = {
        row["day"]: row
        for row in items.annotate(day=TruncDate("order__time_placed"))
        .values("day")
        .annotate(revenue=REVENUE, orders=Count("order", distinct=True))
    }
    # one entry per day, including days without sales, so charts don't skip dates
    daily = []
    for i in range(days):
        day = since + timedelta(days=i)
        row = per_day.get(day, {})
        daily.append(
            {
                "day": day.isoformat(),
                "revenue": round(row.get("revenue") or 0, 2),
                "orders": row.get("orders", 0),
            }
        )

    top_products = [
        {"name": row["product__name"], "units": row["units"], "revenue": round(row["revenue"], 2)}
        for row in items.values("product__name")
        .annotate(units=Sum("quantity"), revenue=REVENUE)
        .order_by("-revenue")[:5]
    ]

    return {
        "days": days,
        "revenue": revenue,
        "orders": orders,
        "units": totals["units"] or 0,
        "customers": totals["customers"],
        "average_order": round(revenue / orders, 2) if orders else 0,
        "daily": daily,
        "top_products": top_products,
    }


def build_customers(business):
    "Everyone who has bought from this store, biggest spenders first"
    rows = (
        OrderItems.objects.filter(product__business=business)
        .values("order__user__username", "order__user__email")
        .annotate(
            orders=Count("order", distinct=True),
            units=Sum("quantity"),
            spent=REVENUE,
            last_order=Max("order__time_placed"),
        )
        .order_by("-spent")
    )
    return [
        {
            "username": row["order__user__username"],
            "email": row["order__user__email"],
            "orders": row["orders"],
            "units": row["units"],
            "spent": round(row["spent"] or 0, 2),
            "last_order": row["last_order"],
        }
        for row in rows
    ]

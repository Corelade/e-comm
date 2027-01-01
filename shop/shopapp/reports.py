from datetime import timedelta
from django.db.models import Count, F, FloatField, Max, OuterRef, Subquery, Sum
from django.db.models.functions import Coalesce, TruncDate
from django.utils.timezone import now

from .models import OrderItems, Refunds


# only for querysets from sold_items(), which works out `net` for each item
REVENUE = Sum("net", output_field=FloatField())


def sold_items(business):
    """
    Everything this store has sold, each item with `net`: what was paid for it minus accepted refunds.
    A refund counts against the day of the sale, not the day it was accepted.
    """
    # a subquery rather than a join, which would count an item once per refund
    refunded = (
        Refunds.objects.filter(order_item=OuterRef("pk"), status=Refunds.ACCEPTED)
        .values("order_item")
        .annotate(total=Sum("amount", output_field=FloatField()))
        .values("total")
    )
    return OrderItems.objects.filter(product__business=business).annotate(
        net=F("quantity") * F("price") - Coalesce(Subquery(refunded), 0.0, output_field=FloatField())
    )


def money(value):
    "Rounded to cents. Adding 0.0 turns a float's -0.0 into 0.0, so a full refund doesn't show as -$0"
    return round(value or 0, 2) + 0.0


def build_report(business, days=30):
    "Sales figures for one store over the last `days` days"
    since = (now() - timedelta(days=days - 1)).date()
    items = sold_items(business).filter(order__time_placed__date__gte=since)

    totals = items.aggregate(
        revenue=REVENUE,
        orders=Count("order", distinct=True),
        units=Sum("quantity"),
        customers=Count("order__user", distinct=True),
    )
    revenue = money(totals["revenue"])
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
                "revenue": money(row.get("revenue")),
                "orders": row.get("orders", 0),
            }
        )

    top_products = [
        {"name": row["product__name"], "units": row["units"], "revenue": money(row["revenue"])}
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
        sold_items(business)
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
            "spent": money(row["spent"]),
            "last_order": row["last_order"],
        }
        for row in rows
    ]

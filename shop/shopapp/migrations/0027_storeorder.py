import django.db.models.deletion
from django.db import migrations, models
from django.db.models import F, FloatField, OuterRef, Subquery, Sum

BATCH = 5000


def backfill(apps, schema_editor):
    "Split every existing order by store. Each part keeps the order's status; balances are not touched"
    Orders = apps.get_model("shopapp", "Orders")
    OrderItems = apps.get_model("shopapp", "OrderItems")
    StoreOrder = apps.get_model("shopapp", "StoreOrder")

    store_order = StoreOrder.objects.filter(
        order=OuterRef("order_id"), business__products=OuterRef("product_id")
    ).values("pk")

    last = Orders.objects.order_by("-pk").values_list("pk", flat=True).first() or 0
    for start in range(1, last + 1, BATCH):
        items = OrderItems.objects.filter(order_id__gte=start, order_id__lt=start + BATCH)
        parts = items.values("order_id", "order__status", "product__business_id").annotate(
            amount=Sum(F("quantity") * F("price"), output_field=FloatField())
        ).order_by()
        StoreOrder.objects.bulk_create([
            StoreOrder(
                order_id=part["order_id"],
                business_id=part["product__business_id"],
                status=part["order__status"],
                amount=round(part["amount"], 2),
            )
            for part in parts
        ], batch_size=1000)
        items.update(store_order=Subquery(store_order))


class Migration(migrations.Migration):

    dependencies = [
        ("shopapp", "0026_productitem_rating_review_count"),
    ]

    operations = [
        migrations.CreateModel(
            name="StoreOrder",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("status", models.CharField(default="Processing", max_length=32)),
                ("amount", models.DecimalField(decimal_places=2, max_digits=12)),
                ("business", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="store_orders", to="shopapp.business")),
                ("order", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="store_orders", to="shopapp.orders")),
            ],
        ),
        migrations.AddConstraint(
            model_name="storeorder",
            constraint=models.UniqueConstraint(fields=("order", "business"), name="one_store_order_per_business"),
        ),
        # nullable until the existing rows are filled in
        migrations.AddField(
            model_name="orderitems",
            name="store_order",
            field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.PROTECT, related_name="items", to="shopapp.storeorder"),
        ),
        migrations.RunPython(backfill, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="orderitems",
            name="store_order",
            field=models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="items", to="shopapp.storeorder"),
        ),
        migrations.AlterField(
            model_name="orders",
            name="status",
            field=models.CharField(default="Processing", editable=False, max_length=32),
        ),
    ]

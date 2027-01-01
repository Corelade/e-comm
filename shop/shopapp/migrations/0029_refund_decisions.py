import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    """
    Refunds point at one order item (not a whole store order) and record the amount and the seller's decision.
    order_item and amount have no default: nothing could create a refund before this, so the table is empty.
    """

    dependencies = [
        ("shopapp", "0028_refunds"),
    ]

    operations = [
        migrations.RemoveField(model_name="refunds", name="order_items_id"),
        migrations.AddField(
            model_name="refunds",
            name="order_item",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT, related_name="refunds", to="shopapp.orderitems"
            ),
        ),
        migrations.AddField(
            model_name="refunds",
            name="amount",
            field=models.DecimalField(decimal_places=2, max_digits=12),
        ),
        migrations.AddField(
            model_name="refunds",
            name="status",
            field=models.CharField(
                choices=[("Pending", "Pending"), ("Accepted", "Accepted"), ("Rejected", "Rejected")],
                default="Pending",
                max_length=10,
            ),
        ),
        migrations.AddField(
            model_name="refunds",
            name="reason",
            field=models.TextField(blank=True, default=""),
        ),
        migrations.AddField(
            model_name="refunds",
            name="resolved_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AlterField(
            model_name="refunds",
            name="refund_id",
            field=models.CharField(max_length=10, unique=True),
        ),
        migrations.AlterField(
            model_name="refunds",
            name="business",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.PROTECT, related_name="refunds", to="shopapp.business"
            ),
        ),
        migrations.AlterField(
            model_name="refunds",
            name="user",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.DO_NOTHING, related_name="refunds", to=settings.AUTH_USER_MODEL
            ),
        ),
    ]

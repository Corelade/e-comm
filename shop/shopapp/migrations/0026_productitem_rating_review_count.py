from django.db import migrations, models
from django.db.models import Avg, Count, IntegerField, OuterRef, Subquery
from django.db.models.functions import Coalesce


def backfill(apps, schema_editor):
    "Fill the new columns from the reviews that already exist"
    ProductItem = apps.get_model("shopapp", "ProductItem")
    Review = apps.get_model("shopapp", "Review")
    reviews = Review.objects.filter(product=OuterRef("pk")).values("product")
    ProductItem.objects.update(
        rating=Subquery(reviews.annotate(avg=Avg("rating")).values("avg")),
        review_count=Coalesce(
            Subquery(reviews.annotate(n=Count("id")).values("n"), output_field=IntegerField()), 0
        ),
    )


class Migration(migrations.Migration):

    dependencies = [
        ("shopapp", "0025_failedorder"),
    ]

    operations = [
        migrations.AddField(
            model_name="productitem",
            name="rating",
            field=models.FloatField(blank=True, editable=False, null=True),
        ),
        migrations.AddField(
            model_name="productitem",
            name="review_count",
            field=models.IntegerField(default=0, editable=False),
        ),
        migrations.RunPython(backfill, migrations.RunPython.noop),
    ]

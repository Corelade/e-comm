"""
Keeps ProductItem.rating and ProductItem.review_count in step with the reviews.

Product lists read those two columns instead of averaging every review on each page load.
Any review saved or deleted through the ORM (views, admin, cascades from deleting a user or
product) updates its product through the signals below. bulk_create, bulk_update and
queryset.update() send no signals: wrap that kind of work in `deferred_ratings()`, which
recalculates every product once at the end.
"""

import threading
from contextlib import contextmanager

from django.db.models import Avg, Count, IntegerField, OuterRef, Subquery
from django.db.models.functions import Coalesce
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import ProductItem, Review

_state = threading.local()


def refresh_ratings(product_ids=None, product_model=ProductItem, review_model=Review):
    "Recalculate rating and review_count for these products (all products if None), in one UPDATE"
    reviews = review_model.objects.filter(product=OuterRef("pk")).values("product")
    products = product_model.objects.all()
    if product_ids is not None:
        products = products.filter(pk__in=product_ids)
    products.update(
        rating=Subquery(reviews.annotate(avg=Avg("rating")).values("avg")),
        review_count=Coalesce(
            Subquery(reviews.annotate(n=Count("id")).values("n"), output_field=IntegerField()), 0
        ),
    )


@contextmanager
def deferred_ratings():
    "Skip per-review updates inside the block (for bulk work), then recalculate every product once"
    _state.deferred = True
    try:
        yield
    finally:
        _state.deferred = False
    refresh_ratings()  # only reached if the block succeeded


@receiver(post_save, sender=Review)
@receiver(post_delete, sender=Review)
def update_product_rating(sender, instance, **kwargs):
    if not getattr(_state, "deferred", False):
        refresh_ratings([instance.product_id])

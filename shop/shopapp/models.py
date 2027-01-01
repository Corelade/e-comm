from decimal import Decimal

from django.db import models, transaction
from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db.models import Q


# Create your models here.
class User(AbstractUser):
    account_balance = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))


class ForgotPasswordToken(models.Model):
    user = models.ForeignKey(User, on_delete=models.DO_NOTHING)
    created_at = models.DateTimeField(auto_now_add=True)
    valid = models.BooleanField(default=True, help_text='if token expired')
    validated = models.BooleanField(default=False, help_text='If this specific token was used to change password')
    token = models.CharField(max_length=50)

class Business(models.Model):
    owner = models.OneToOneField(
        User, on_delete=models.CASCADE, null=False, blank=False
    )
    business_name = models.CharField(
        max_length=100, null=False, blank=False, unique=True
    )
    date_created = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.business_name


class ProductItem(models.Model):
    name = models.CharField(max_length=50, blank=False, null=False)
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="products"
    )
    price = models.IntegerField(default=0, blank=False, null=False)
    date_added = models.DateTimeField(auto_now_add=True)
    deleted = models.BooleanField(default=False)
    quantity = models.IntegerField(default=1, validators=[MinValueValidator(0)])
    description = models.TextField(blank=True, default="")
    # summary of this product's reviews, kept up to date by shopapp/ratings.py so product
    # lists don't have to average every review on each page load
    rating = models.FloatField(null=True, blank=True, editable=False)
    review_count = models.IntegerField(default=0, editable=False)

    def __str__(self) -> str:
        return self.name

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["business", "name"], name="unique_business_product"
            ),
            # models.CheckConstraint(check=Q(quantity__gte=0), name='quantity_greater_than_0'),
        ]


class ProductItemMods(models.Model):
    product = models.ForeignKey(ProductItem, on_delete=models.DO_NOTHING)
    field = models.CharField(max_length=50, blank=False, null=False)
    previous_value = models.TextField()
    current_value = models.TextField()
    date_modified = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.product.name} -> Former Value = {self.previous_value} -> Current Value = {self.current_value}"


ORDER_STATUSES = ["Processing", "Shipped", "Delivered"]
# overall status of an order when only some of its stores have shipped; stores can't set this one
PARTIALLY_SHIPPED = "Partially shipped"


class Orders(models.Model):
    order_id = models.CharField(max_length=12, unique=True)
    user = models.ForeignKey(User, on_delete=models.DO_NOTHING)
    time_placed = models.DateTimeField(auto_now_add=True)
    amount = models.FloatField(default=0)
    # overall status, worked out from each store's part of the order (see StoreOrder)
    status = models.CharField(max_length=32, default='Processing', editable=False)
    discount_code = models.CharField(max_length=20, blank=True, default="")

    def refresh_status(self):
        "Recalculate the overall status from the store orders"
        with transaction.atomic():
            # lock the order, so two stores updating at once can't leave an out of date status behind
            Orders.objects.select_for_update().get(pk=self.pk)
            statuses = set(self.store_orders.values_list("status", flat=True))
            if not statuses:
                return
            if len(statuses) == 1:
                self.status = statuses.pop()
            elif statuses == {"Shipped", "Delivered"}:
                self.status = "Shipped"
            else:
                self.status = PARTIALLY_SHIPPED
            self.save(update_fields=["status"])


class StoreOrder(models.Model):
    "One store's part of an order, with its own status and total"

    order = models.ForeignKey(Orders, on_delete=models.PROTECT, related_name="store_orders")
    business = models.ForeignKey(Business, on_delete=models.PROTECT, related_name="store_orders")
    status = models.CharField(max_length=32, default="Processing")
    # what the buyer paid this store (after any discount), and what the store's owner was credited
    amount = models.DecimalField(max_digits=12, decimal_places=2)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["order", "business"], name="one_store_order_per_business")
        ]

    def __str__(self):
        return f"{self.order.order_id} - {self.business.business_name} - {self.status}"

    def save(self, *args, **kwargs):
        adding = self._state.adding
        with transaction.atomic():
            super().save(*args, **kwargs)
            if not adding:  # a new order and its parts all start as Processing
                self.order.refresh_status()


class OrderItems(models.Model):
    order = models.ForeignKey(Orders, on_delete=models.DO_NOTHING)
    store_order = models.ForeignKey(StoreOrder, on_delete=models.PROTECT, related_name="items")
    product = models.ForeignKey(ProductItem, on_delete=models.DO_NOTHING)
    quantity = models.IntegerField(blank=False, null=False)
    # unit price actually paid (after any discount), so later price changes don't rewrite history
    price = models.FloatField(default=0)

    def refundable_quantity(self):
        "Units not already refunded or waiting on the seller. Rejected requests don't count"
        # summed in Python so lists that prefetch `refunds` don't run a query per item
        used = sum(r.quantity for r in self.refunds.all() if r.status != Refunds.REJECTED)
        return max(self.quantity - used, 0)


class FailedOrder(models.Model):
    "A checkout that was refused. Kept apart from Orders so reports and order lists only ever see real purchases"

    INSUFFICIENT_BALANCE = "insufficient_balance"
    OUT_OF_STOCK = "out_of_stock"
    INVALID_DISCOUNT = "invalid_discount"
    ORDER_ID_COLLISION = "order_id_collision"
    REASONS = [
        (INSUFFICIENT_BALANCE, "Not enough balance"),
        (OUT_OF_STOCK, "Out of stock"),
        (INVALID_DISCOUNT, "Invalid discount code"),
        (ORDER_ID_COLLISION, "Could not generate an order id"),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="failed_orders")
    reason = models.CharField(max_length=32, choices=REASONS)
    detail = models.CharField(max_length=255, blank=True, default="")  # message shown to the buyer
    # what the basket would have cost; null when it failed before the total was worked out
    amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    balance = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)  # buyer's balance at the time
    discount_code = models.CharField(max_length=20, blank=True, default="")
    # [{"product": id, "name": str, "quantity": int, "price": float}]; a snapshot, so deleted products don't matter
    items = models.JSONField(default=list)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    def __str__(self):
        return f"{self.user} - {self.reason} - {self.created_at:%Y-%m-%d %H:%M}"


class Discount(models.Model):
    business = models.ForeignKey(
        Business, on_delete=models.CASCADE, related_name="discounts"
    )
    code = models.CharField(max_length=20, unique=True)
    percent = models.IntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(90)]
    )
    active = models.BooleanField(default=True)
    date_created = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.code} ({self.percent}%)"


class Review(models.Model):
    product = models.ForeignKey(
        ProductItem, on_delete=models.CASCADE, related_name="reviews"
    )
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="reviews")
    rating = models.IntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    comment = models.TextField(blank=True, default="")
    date_created = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["product", "user"], name="one_review_per_user")
        ]

    def __str__(self):
        return f"{self.product.name} - {self.rating}/5"


class Wishlist(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="wishlist")
    product = models.ForeignKey(
        ProductItem, on_delete=models.CASCADE, related_name="wishlisted"
    )
    date_added = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "product"], name="unique_wishlist_item")
        ]


class Refunds(models.Model):
    "A buyer's request for their money back on one item of an order. The item's store accepts or rejects it"

    PENDING = "Pending"
    ACCEPTED = "Accepted"
    REJECTED = "Rejected"
    STATUSES = [(PENDING, "Pending"), (ACCEPTED, "Accepted"), (REJECTED, "Rejected")]

    refund_id = models.CharField(max_length=10, unique=True)
    user = models.ForeignKey(User, on_delete=models.DO_NOTHING, related_name="refunds")
    business = models.ForeignKey(Business, on_delete=models.PROTECT, related_name="refunds")
    order_item = models.ForeignKey(OrderItems, on_delete=models.PROTECT, related_name="refunds")
    quantity = models.IntegerField(validators=[MinValueValidator(1)])
    # what moves from the seller to the buyer if accepted: quantity x the unit price actually paid
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    status = models.CharField(max_length=10, choices=STATUSES, default=PENDING)
    reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    resolved_at = models.DateTimeField(null=True, blank=True)  # when the seller accepted or rejected it

    def __str__(self):
        return f"{self.refund_id} - {self.status}"

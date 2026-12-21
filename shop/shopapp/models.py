from decimal import Decimal

from django.db import models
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


class Orders(models.Model):
    order_id = models.CharField(max_length=12, unique=True)
    user = models.ForeignKey(User, on_delete=models.DO_NOTHING)
    time_placed = models.DateTimeField(auto_now_add=True)
    amount = models.FloatField(default=0)
    status = models.CharField(max_length=32, default='Processing')
    discount_code = models.CharField(max_length=20, blank=True, default="")


class OrderItems(models.Model):
    order = models.ForeignKey(Orders, on_delete=models.DO_NOTHING)
    product = models.ForeignKey(ProductItem, on_delete=models.DO_NOTHING)
    quantity = models.IntegerField(blank=False, null=False)
    # unit price actually paid (after any discount), so later price changes don't rewrite history
    price = models.FloatField(default=0)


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

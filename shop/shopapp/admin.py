from django.contrib import admin

# Register your models here.
from .models import User, Business, ProductItem, Orders, StoreOrder, OrderItems, Discount, Review, Wishlist, FailedOrder, Refunds

for model in [User, Business, ProductItem, Orders, StoreOrder, OrderItems, Discount, Review, Wishlist, FailedOrder]:
    admin.site.register(model)


@admin.register(Refunds)
class RefundsAdmin(admin.ModelAdmin):
    "Status is read-only: changing it here would not move any money"
    list_display = ["refund_id", "user", "business", "amount", "status", "created_at"]
    list_filter = ["status"]
    readonly_fields = ["status", "amount", "resolved_at"]

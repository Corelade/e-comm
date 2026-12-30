from django.contrib import admin

# Register your models here.
from .models import User, Business, ProductItem, Orders, StoreOrder, OrderItems, Discount, Review, Wishlist, FailedOrder

for model in [User, Business, ProductItem, Orders, StoreOrder, OrderItems, Discount, Review, Wishlist, FailedOrder]:
    admin.site.register(model)

from rest_framework.permissions import BasePermission
from .models import Business, ProductItem, Discount, Orders
# import logging

# logging.basicConfig(level=logging.INFO)

class IsBusinessOwner(BasePermission):
    def has_permission(self, request, view):
        business_name = view.kwargs.get("business_name")
        try:
            business = Business.objects.get(business_name=business_name)
            return business.owner == request.user
        except Business.DoesNotExist:
            return False

    def has_object_permission(self, request, view, obj):
        if isinstance(obj, Business):
            return obj.owner == request.user
        elif isinstance(obj, ProductItem):
            return obj.business.owner == request.user
        elif isinstance(obj, Discount):
            return obj.business.owner == request.user
        elif isinstance(obj, Orders):
            return obj.orderitems_set.filter(product__business__owner=request.user).exists()
        return False

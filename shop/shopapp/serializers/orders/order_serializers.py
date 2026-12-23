from rest_framework import serializers
from shopapp.models import Orders, OrderItems, ProductItem, ORDER_STATUSES
from shopapp.utils import merge_payload
        
PRODUCT_CACHE = "_order_products"


class CachedProductField(serializers.PrimaryKeyRelatedField):
    "Looks products up in the batch the list serializer loaded, instead of one query per item"

    def to_internal_value(self, data):
        cache = self.context.get(PRODUCT_CACHE)
        if cache is None:
            return super().to_internal_value(data)
        if isinstance(data, bool):
            self.fail("incorrect_type", data_type=type(data).__name__)
        try:
            pk = int(data)
        except (TypeError, ValueError):
            self.fail("incorrect_type", data_type=type(data).__name__)
        if pk not in cache:
            self.fail("does_not_exist", pk_value=data)
        return cache[pk]


class CreateOrderListSerializer(serializers.ListSerializer):
    def to_internal_value(self, data):
        ids = set()
        if isinstance(data, list):
            for item in data:
                if not isinstance(item, dict) or isinstance(item.get("id"), bool):
                    continue
                try:
                    ids.add(int(item.get("id")))
                except (TypeError, ValueError):
                    pass
        # one query for every product in the cart, with its store (needed for the owner check)
        products = self.child.fields["id"].get_queryset().filter(pk__in=ids).select_related("business")
        self.context[PRODUCT_CACHE] = {p.pk: p for p in products}
        return super().to_internal_value(data)


class CreateOrderSerializer(serializers.ModelSerializer):
    id = CachedProductField(
        queryset=ProductItem.objects.filter(deleted=False)
    )

    class Meta:
        model = OrderItems
        fields = ["id", "quantity"]
        list_serializer_class = CreateOrderListSerializer

    def validate_quantity(self, value):
        if value < 1:
            raise serializers.ValidationError("Quantity must be at least 1.")
        return value

class OrderSerializer(serializers.ModelSerializer):
    class Meta:
        model = Orders
        fields = ["order_id", "amount", "time_placed", "discount_code"]


class OrderItemSerializer(serializers.ModelSerializer):
    product = serializers.CharField(source="product.name")
    product_id = serializers.ReadOnlyField()
    business = serializers.CharField(source="product.business.business_name")

    class Meta:
        model = OrderItems
        fields = ["product", "product_id", "business", "quantity", "price"]


class MyOrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(source="orderitems_set", many=True)

    class Meta:
        model = Orders
        fields = ["order_id", "amount", "time_placed", "status", "discount_code", "items"]


class BusinessOrderSerializer(serializers.ModelSerializer):
    "An order as one store sees it: only that store's items and their total"
    customer = serializers.CharField(source="user.username")
    email = serializers.CharField(source="user.email")
    items = serializers.SerializerMethodField()
    total = serializers.SerializerMethodField()

    class Meta:
        model = Orders
        fields = ["order_id", "time_placed", "status", "discount_code", "customer", "email", "items", "total"]

    # `business_items` is prefetched by the view, filtered to the store
    def get_items(self, obj):
        return OrderItemSerializer(obj.business_items, many=True).data

    def get_total(self, obj):
        return round(sum(item.quantity * item.price for item in obj.business_items), 2)


class OrderStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = Orders
        fields = ["order_id", "status"]
        read_only_fields = ["order_id"]

    def validate_status(self, value):
        if value not in ORDER_STATUSES:
            raise serializers.ValidationError(f"Status must be one of {', '.join(ORDER_STATUSES)}.")
        return value

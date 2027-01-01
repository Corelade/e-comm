from rest_framework import serializers
from shopapp.models import Orders, OrderItems, ProductItem, StoreOrder, Refunds, ORDER_STATUSES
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


class ItemRefundSerializer(serializers.ModelSerializer):
    class Meta:
        model = Refunds
        fields = ["refund_id", "quantity", "status"]


class MyOrderItemSerializer(OrderItemSerializer):
    "An item as its buyer sees it: with its refunds, and how many units can still be refunded"
    refunds = ItemRefundSerializer(many=True)
    refundable = serializers.IntegerField(source="refundable_quantity")

    class Meta(OrderItemSerializer.Meta):
        fields = ["id", *OrderItemSerializer.Meta.fields, "refunds", "refundable"]


class StoreStatusSerializer(serializers.ModelSerializer):
    "How far one store has got with its part of an order"
    business = serializers.CharField(source="business.business_name")

    class Meta:
        model = StoreOrder
        fields = ["business", "status"]


class MyOrderSerializer(serializers.ModelSerializer):
    items = MyOrderItemSerializer(source="orderitems_set", many=True)
    stores = StoreStatusSerializer(source="store_orders", many=True)

    class Meta:
        model = Orders
        fields = ["order_id", "amount", "time_placed", "status", "discount_code", "items", "stores"]


class BusinessOrderSerializer(serializers.ModelSerializer):
    "An order as one store sees it: only that store's items and their total"
    order_id = serializers.CharField(source="order.order_id")
    time_placed = serializers.DateTimeField(source="order.time_placed")
    discount_code = serializers.CharField(source="order.discount_code")
    customer = serializers.CharField(source="order.user.username")
    email = serializers.CharField(source="order.user.email")
    items = OrderItemSerializer(many=True)
    total = serializers.FloatField(source="amount")

    class Meta:
        model = StoreOrder
        fields = ["order_id", "time_placed", "status", "discount_code", "customer", "email", "items", "total"]


class OrderStatusSerializer(serializers.ModelSerializer):
    order_id = serializers.CharField(source="order.order_id", read_only=True)

    class Meta:
        model = StoreOrder
        fields = ["order_id", "status"]

    def validate_status(self, value):
        if value not in ORDER_STATUSES:
            raise serializers.ValidationError(f"Status must be one of {', '.join(ORDER_STATUSES)}.")
        return value

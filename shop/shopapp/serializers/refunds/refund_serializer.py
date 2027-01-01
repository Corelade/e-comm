from decimal import Decimal

from django.db import IntegrityError, transaction
from rest_framework import serializers
from shopapp.models import OrderItems, Refunds
from shopapp.utils import generate_order_id


class RefundSerializer(serializers.ModelSerializer):
    "A refund as the buyer sees it in their history"
    order_id = serializers.CharField(source="order_item.order.order_id")
    product = serializers.CharField(source="order_item.product.name")
    product_id = serializers.IntegerField(source="order_item.product_id")
    business = serializers.CharField(source="business.business_name")
    amount = serializers.FloatField()

    class Meta:
        model = Refunds
        fields = [
            "refund_id", "order_id", "product", "product_id", "business", "quantity",
            "amount", "status", "reason", "created_at", "resolved_at",
        ]


class BusinessRefundSerializer(RefundSerializer):
    "A refund as the seller sees it: also says who is asking"
    customer = serializers.CharField(source="user.username")
    email = serializers.CharField(source="user.email")

    class Meta(RefundSerializer.Meta):
        fields = [*RefundSerializer.Meta.fields, "customer", "email"]


class CreateRefundSerializer(serializers.ModelSerializer):
    reason = serializers.CharField(required=False, allow_blank=True, allow_null=True, max_length=500)

    class Meta:
        model = Refunds
        fields = ["order_item", "quantity", "reason"]

    def validate_order_item(self, item):
        # same message as an id that doesn't exist, so buyers can't probe other people's orders
        if item.order.user_id != self.context["request"].user.pk:
            self.fields["order_item"].fail("does_not_exist", pk_value=item.pk)
        return item

    def create(self, validated_data):
        quantity = validated_data["quantity"]
        for _ in range(10):
            try:
                with transaction.atomic():
                    # lock the item, so two requests at once can't both claim the same units
                    item = (
                        OrderItems.objects.select_for_update(of=("self",))
                        .select_related("store_order")
                        .get(pk=validated_data["order_item"].pk)
                    )
                    left = item.refundable_quantity()
                    if left == 0:
                        raise serializers.ValidationError(
                            {"detail": "This item has already been refunded or has a refund in progress"}
                        )
                    if quantity > left:
                        raise serializers.ValidationError({"detail": f"You can only refund {left} of this item"})
                    return Refunds.objects.create(
                        refund_id=generate_order_id(10),
                        user=self.context["request"].user,
                        business_id=item.store_order.business_id,
                        order_item=item,
                        quantity=quantity,
                        amount=quantity * Decimal(str(item.price)),
                        reason=validated_data.get("reason") or "",
                    )
            except IntegrityError:  # refund_id already taken: try another
                continue
        raise serializers.ValidationError({"detail": "Could not generate unique refund id"})

    def to_representation(self, refund):
        return RefundSerializer(refund, context=self.context).data

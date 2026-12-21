from rest_framework import serializers
from shopapp.models import Business
from shopapp.serializers.products.product_serializer import ProductItemSerializer


class BusinessSerializer(serializers.ModelSerializer):
    class Meta:
        model = Business
        # fields = ['business_name']
        fields = "__all__"


class CreateBusinessSerializer(serializers.ModelSerializer):
    owner = serializers.ReadOnlyField(source="owner.username")

    class Meta:
        model = Business
        fields = ["business_name", "owner"]

    def validate(self, attrs):
        user = self.context["request"].user
        if Business.objects.filter(owner=user).exists():
            raise serializers.ValidationError(
                {"detail": "You already have a business."}
            )
        return attrs


class AdminBusinessSerializer(serializers.ModelSerializer):
    products = ProductItemSerializer(many=True)
    # products = serializers.SerializerMethodField()
    owner = serializers.ReadOnlyField(source='owner.username')

    class Meta:
        model = Business
        fields = "__all__"

    # def get_products(self, obj):
    #     qs = obj.products.filter(deleted=False)
    #     return ProductItemSerializer(qs, many=True).data
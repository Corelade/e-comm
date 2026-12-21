from rest_framework import serializers
from shopapp.models import Discount


class DiscountSerializer(serializers.ModelSerializer):
    # uniqueness is checked in validate_code, after the code is normalised
    code = serializers.CharField(max_length=20)

    class Meta:
        model = Discount
        fields = ["id", "code", "percent", "active", "date_created"]
        read_only_fields = ["date_created"]

    def validate_code(self, value):
        value = value.strip().upper()
        if not value.isalnum():
            raise serializers.ValidationError("Use letters and numbers only.")

        discounts = Discount.objects.filter(code=value)
        if self.instance is not None:
            discounts = discounts.exclude(pk=self.instance.pk)
        if discounts.exists():
            raise serializers.ValidationError("That code is already taken.")
        return value

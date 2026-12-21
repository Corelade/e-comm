from rest_framework import serializers, permissions
from shopapp.models import ProductItem, ProductItemMods, Review


class ProductItemSerializer(serializers.ModelSerializer):
    business = serializers.ReadOnlyField(source="business.business_name")
    description = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    # filled in by the marketplace queries (annotate); None elsewhere
    rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = ProductItem
        fields = ["id", "name", "price", "quantity", "deleted", "business", "description", "rating", "review_count"]

    def get_rating(self, obj):
        rating = getattr(obj, "rating", None)
        return round(rating, 1) if rating is not None else None

    def get_review_count(self, obj):
        return getattr(obj, "review_count", 0)

    def validate(self, attrs):
        # skip_validate = self.context.get('skip_validate', None)
        # if not skip_validate:
        if self.context['request'].method not in permissions.SAFE_METHODS:
            
            business = self.context["business"]
            if "name" in attrs:
                attrs['name'] = attrs['name'].strip().casefold()
                if ProductItem.objects.filter(name=attrs["name"], business=business).exists():
                    raise serializers.ValidationError(
                        {
                            "detail": "Item with same name exists already, do you want to update instead"
                        }
                    )

        return attrs


class ReviewSerializer(serializers.ModelSerializer):
    user = serializers.SerializerMethodField()
    comment = serializers.CharField(max_length=1000, required=False, allow_blank=True)

    class Meta:
        model = Review
        fields = ["id", "rating", "comment", "user", "date_created"]

    def get_user(self, obj):
        "First name and last initial, e.g. 'Ada O.'"
        user = obj.user
        if user.first_name:
            last = f" {user.last_name[0].upper()}." if user.last_name else ""
            return f"{user.first_name.title()}{last}"
        return user.username

from rest_framework import serializers
from shopapp.models import User, Business
from shopapp.serializers.products.product_serializer import ProductItemSerializer


class UserSerializer(serializers.ModelSerializer):
    business = serializers.StringRelatedField()
    # keep returning a JSON number, as before the switch to DecimalField
    account_balance = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True, coerce_to_string=False)
    
    class Meta:
        model = User
        fields = ['username', 'email', 'business', 'account_balance']


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()
    
    def validate_email(self, value):
        if not User.objects.filter(email=value).exists():
            raise serializers.ValidationError("Email does not exist.")
        return value
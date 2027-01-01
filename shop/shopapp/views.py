from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.shortcuts import render, get_object_or_404
from django.db import transaction
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.tokens import default_token_generator
from django.db.utils import IntegrityError
from django.template.loader import render_to_string
from django.utils.timezone import now
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from django.utils.encoding import force_bytes


from rest_framework.views import APIView
from rest_framework.generics import CreateAPIView
from rest_framework.authtoken.models import Token
from rest_framework.authentication import TokenAuthentication
from rest_framework.exceptions import ValidationError, ParseError
from rest_framework.response import Response
from rest_framework import (
    authentication,
    permissions,
    generics,
    serializers,
    status,
)
from rest_framework.permissions import SAFE_METHODS


from .utils import is_valid_text, generate_order_id, merge_payload
from .models import *
from .permissions import IsBusinessOwner

from shopapp.serializers.users.user_serializer import (
    UserSerializer,
    ForgotPasswordSerializer,
)
from shopapp.serializers.business.business_serializer import (
    BusinessSerializer,
    CreateBusinessSerializer,
    AdminBusinessSerializer,
)
from shopapp.serializers.products.product_serializer import (
    ProductItemSerializer,
    ReviewSerializer,
)
from shopapp.serializers.orders.order_serializers import (
    CreateOrderSerializer,
    OrderSerializer,
    MyOrderSerializer,
    BusinessOrderSerializer,
    OrderStatusSerializer,
)
from shopapp.serializers.refunds.refund_serializer import (
    CreateRefundSerializer,
    RefundSerializer,
    BusinessRefundSerializer,
)
from shopapp.serializers.discounts.discount_serializer import DiscountSerializer
from shopapp.reports import build_report, build_customers, money, sold_items, REVENUE
from shopapp.ai import ask_store_assistant
from django.conf import settings
from django.db.models import Q, Sum, Min, Count
from shopapp.pagination import StandardPagination
import openai
import sentry_sdk

# from shopapp.tasks import tasks
from shopapp.tasks.tasks import send_email
import time, os

url = os.getenv("BASE_URL")

def trigger_error(request):
    division_by_zero = 1 / 0

class RegisterView(CreateAPIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        try:
            data = request.data
            is_valid_data, message, field = is_valid_text(**data)
            if not is_valid_data:
                return Response(
                    {"success": False, "message": message, "field": field},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            firstname = data["firstname"].strip().casefold()
            lastname = data["lastname"].strip().casefold()
            email = data["email"].strip().casefold()
            password = data["password"].strip()
            confirm_password = data["confirm_password"].strip()

            if password != confirm_password:
                return Response(
                    {"success": False, "message": "Passwords do not Match", "field": "confirm_password"},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if User.objects.filter(email=email).exists():
                data = {"success": False, "message": "Email already exists", "field": "email"}
                return Response(data, status=status.HTTP_400_BAD_REQUEST)

            # user = None
            user = User.objects.create_user(
                email=email,
                password=password,
                username=firstname,
                last_name=lastname,
                first_name=firstname,
            )
            # print("-here-")

            # user_serializer = UserSerializer(user).data
            html_message = render_to_string(
                "welcome.html",
                {
                    "user": user.username.capitalize(),
                    "site_name": "ShopApp",
                    "login_url": f"{url}/login",
                    "year": now().year,
                },
            )
            send_email.delay(
                subject="Welcome To ShopApp",
                message="",
                html_message=html_message,
                recipient=["kolade430@gmail.com"],
            )

            return Response({"success": True}, status=status.HTTP_201_CREATED)
        except Exception as e:
            print(str(e))
            raise ParseError("err")


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        data = request.data
        email, password = data["email"], data["password"]
        user = authenticate(
            request,
            email=email,
            password=password,
        )
        if user is not None:
            login(request, user)
            user_serializer = UserSerializer(user).data
            token, _ = Token.objects.get_or_create(user=user)
            return Response(
                {"success": True, "user": user_serializer, "token": token.key},
                status=status.HTTP_200_OK,
            )
        return Response(
            {
                "success": False,
                "message": "Email or Password Incorrect",
            },
            status=status.HTTP_401_UNAUTHORIZED,
        )


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        token = Token.objects.get(user=request.user)
        token.delete()
        logout(request)
        return Response({"success": True})


class ForgotPasswordView(generics.CreateAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = ForgotPasswordSerializer

    def perform_create(self, serializer):
        email = serializer.validated_data["email"]
        user = User.objects.get(email=email)

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        ForgotPasswordToken.objects.create(user=user, token=token)

        reset_link = f"{url}/reset-password/{uid}/{token}/"

        html_message = render_to_string(
            "forgot_password.html",
            {
                "reset_link": reset_link,
                "year": now().year,
            },
        )
        send_email.delay(
            subject="Your Password Reset Link",
            message="",
            html_message=html_message,
            recipient=[email],
        )


# test forgotpasswordview and resetpasswordview


class ResetPasswordView(APIView):
    # once user resets password, change all tokens to invalid
    permission_classes = [permissions.AllowAny]

    def get_user(self, uid):
        try:
            uid = urlsafe_base64_decode(uid).decode()
            return User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            raise ValidationError({"message": "Invalid Request"})

    def get_token(self, token):
        try:
            tok = ForgotPasswordToken.objects.get(token=token, valid=True)
            return tok
        except ForgotPasswordToken.DoesNotExist:
            raise ValidationError({"message": "Invalid Link"})

    def get(self, request, *args, **kwargs):
        uid = request.query_params.get("uid")
        token = request.query_params.get("token")

        user = self.get_user(uid)

        self.get_token(token)

        if not default_token_generator.check_token(user, token):
            raise ValidationError({"message": "Token expired or invalid"})

        return Response({"success": True})

    def post(self, request):
        data = request.data
        password = data.get("password")
        confirm_password = data.get("confirm_password")
        uid = data.get("uid")
        token = data.get("token")

        if password != confirm_password:
            raise ValidationError({"message": "Passwords do not match"})

        user = self.get_user(uid)
        tok = self.get_token(token)

        user.set_password(password)
        user.save()

        ForgotPasswordToken.objects.filter(user=user).update(valid=False)
        tok.validated = True
        tok.save(update_fields=["validated"])
        return Response({"success": True})


class IndexView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):

        user = request.user
        user_serializer = UserSerializer(user).data
        # the product list itself is paginated at products/; this only feeds the homepage stats,
        # so it counts what the marketplace actually lists (sold out items are hidden there)
        stats = ProductItem.objects.filter(deleted=False, quantity__gt=0).aggregate(
            products=Count("id"), cheapest=Min("price")
        )
        data = {
            "success": True,
            "user": user_serializer,
            "is_authenticated": user.is_authenticated,
            "stats": stats,
        }
        return Response(data)


class ProductListView(generics.ListAPIView):
    """
    Public marketplace listing, paginated.
    ?q=   search product or store name
    ?sort=featured | price-asc | price-desc | name
    ?in_stock=1
    ?store=  products from one store
    ?exclude=  leave one product out (for "more from this store")
    ?ids=1,2,3  fetch specific products (the cart uses this to re-check price and stock)
    """

    permission_classes = [permissions.AllowAny]
    # public data: never fail because a browser sends a stale token
    authentication_classes = []
    serializer_class = ProductItemSerializer
    pagination_class = StandardPagination

    SORTS = {
        "featured": "id",
        "price-asc": "price",
        "price-desc": "-price",
        "name": "name",
    }

    def get_queryset(self):
        params = self.request.query_params
        products = ProductItem.objects.filter(
            deleted=False, quantity__gt=0
        ).select_related("business")

        ids = [i for i in params.get("ids", "").split(",") if i.strip().isdigit()]
        if ids:
            return products.filter(id__in=ids).order_by("id")

        q = params.get("q", "").strip()
        if q:
            products = products.filter(
                Q(name__icontains=q) | Q(business__business_name__icontains=q)
            )
        if params.get("in_stock") in ["1", "true"]:
            products = products.filter(quantity__gt=0)
        if params.get("store"):
            products = products.filter(business__business_name=params["store"])
        if params.get("exclude", "").isdigit():
            products = products.exclude(id=params["exclude"])

        sort = self.SORTS.get(params.get("sort"), "id")
        return products.order_by(sort, "id")


def review_blocked_reason(user, product):
    "Why `user` can't review `product`, or None if they can"
    if product.business.owner_id == user.id:
        return "You can't review your own product."
    if not OrderItems.objects.filter(order__user=user, product=product).exists():
        return "Only customers who bought this product can review it."
    return None


class ProductDetailView(generics.RetrieveAPIView):
    "Public product page: details, rating summary and, for logged in users, their review"

    permission_classes = [permissions.AllowAny]
    serializer_class = ProductItemSerializer

    def get_queryset(self):
        return ProductItem.objects.filter(deleted=False).select_related("business")

    def retrieve(self, request, *args, **kwargs):
        product = self.get_object()
        data = self.get_serializer(product).data

        counts = dict(product.reviews.values_list("rating").annotate(Count("id")))
        data["rating_breakdown"] = {
            star: counts.get(star, 0) for star in range(5, 0, -1)
        }

        data["can_review"] = False
        data["review_note"] = "Log in to review this product."
        data["my_review"] = None
        if request.user.is_authenticated:
            reason = review_blocked_reason(request.user, product)
            data["can_review"] = reason is None
            data["review_note"] = reason
            mine = product.reviews.filter(user=request.user).first()
            data["my_review"] = ReviewSerializer(mine).data if mine else None
        data["in_wishlist"] = (
            request.user.is_authenticated
            and product.wishlisted.filter(user=request.user).exists()
        )
        return Response(data)


class ProductReviewsView(generics.ListCreateAPIView):
    """
    GET  newest reviews first, paginated
    POST {rating, comment} adds a review, or updates yours if you already left one
    """

    serializer_class = ReviewSerializer
    pagination_class = StandardPagination

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        return (
            Review.objects.filter(product_id=self.kwargs["pk"], product__deleted=False)
            .select_related("user")
            .order_by("-date_created", "-id")
        )

    def create(self, request, *args, **kwargs):
        product = get_object_or_404(ProductItem, pk=self.kwargs["pk"], deleted=False)
        reason = review_blocked_reason(request.user, product)
        if reason:
            return Response({"detail": reason}, status=status.HTTP_403_FORBIDDEN)

        existing = product.reviews.filter(user=request.user).first()
        serializer = self.get_serializer(existing, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save(product=product, user=request.user)
        return Response(
            serializer.data,
            status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED,
        )


class WishlistView(generics.ListAPIView):
    """
    GET   the logged in user's saved products, newest first (sold out ones included)
    POST  {product: id} saves a product
    """

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ProductItemSerializer
    pagination_class = StandardPagination

    def get_queryset(self):
        return (
            ProductItem.objects.filter(wishlisted__user=self.request.user, deleted=False)
            .select_related("business")
            .order_by("-wishlisted__date_added")
        )

    def post(self, request, *args, **kwargs):
        product = get_object_or_404(
            ProductItem, pk=request.data.get("product"), deleted=False
        )
        _, created = Wishlist.objects.get_or_create(user=request.user, product=product)
        return Response(
            {"detail": "Saved to your wishlist"},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class WishlistItemView(APIView):
    "DELETE removes a product from the wishlist"

    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, pk):
        Wishlist.objects.filter(user=request.user, product_id=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CreateBusinessView(CreateAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = CreateBusinessSerializer

    def perform_create(self, serializer):
        return serializer.save(owner=self.request.user)

    def get_serializer_context(self):
        return super().get_serializer_context()


class AdminBusinessView(generics.RetrieveAPIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = AdminBusinessSerializer
    lookup_field = "business_name"

    def get_queryset(self):
        business = Business.objects.all()
        return business


class CreateProductView(generics.CreateAPIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = ProductItemSerializer

    def get_business(self):
        return Business.objects.get(business_name=self.kwargs["business_name"])

    def get_queryset(self):
        return ProductItem.objects.filter(business=self.get_business())

    def perform_create(self, serializer):
        serializer.save(business=self.get_business())

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["business"] = self.get_business()
        return context


class ProductViewDetail(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = ProductItemSerializer

    def get_business(self):
        return Business.objects.get(business_name=self.kwargs["business_name"])

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["business"] = self.get_business()
        return context

    def get_queryset(self):
        if self.request.method in ["PUT", "PATCH"]:
            products = ProductItem.objects.filter(
                business__business_name=self.kwargs["business_name"],
            )
        else:
            products = ProductItem.objects.filter(
                business__business_name=self.kwargs["business_name"],
                deleted=False,
            )
        return products

    def perform_update(self, serializer):
        instance = self.get_object()
        old = {
            "name": instance.name,
            "price": instance.price,
            "quantity": instance.quantity,
            "description": instance.description,
        }

        with transaction.atomic():
            product = serializer.save()

            new = {
                "name": product.name,
                "price": product.price,
                "quantity": product.quantity,
                "description": product.description,
            }

            for field in old:
                if old[field] != new[field]:
                    ProductItemMods.objects.create(
                        product=product,
                        field=field,
                        previous_value=str(old[field]),
                        current_value=str(new[field]),
                    )

    def perform_destroy(self, instance):
        instance.deleted = True
        instance.save(update_fields=["deleted"])


class PlaceOrderView(generics.CreateAPIView):
    permission_classes = [
        permissions.IsAuthenticated,
    ]
    serializer_class = CreateOrderSerializer

    def get_queryset(self):
        return Orders.objects.all()

    def get_serializer(self, *args, **kwargs):
        kwargs["many"] = True
        return super().get_serializer(*args, **kwargs)

    def get_discount(self):
        "Optional ?discount=CODE, applied to items from the store that owns the code"
        code = self.request.query_params.get("discount", "").strip().upper()
        if not code:
            return None
        discount = Discount.objects.filter(code=code, active=True).first()
        if discount is None:
            raise serializers.ValidationError(
                {"detail": "Invalid discount code"}, code=FailedOrder.INVALID_DISCOUNT
            )
        return discount

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        self.attempt = {"amount": None, "prices": {}}  # filled in by perform_create as it goes
        try:
            self.discount = self.get_discount()
            resp, order, forbidden_ids = self.perform_create(serializer)
        except serializers.ValidationError as e:
            # the order's transaction has already been rolled back, so this record survives
            self.record_failure(serializer, e)
            raise

        order = OrderSerializer(order).data

        response_data = {
            "message": "Order created successfully",
            "order_items": serializer.data,
            "order_data": order,
            "extra_info": {"processed_by": request.user.username},
        }
        resp_status = status.HTTP_201_CREATED
        response_data["extra_info"]["unprocessed"] = forbidden_ids

        if not resp:
            resp_status = status.HTTP_406_NOT_ACCEPTABLE
            response_data["message"] = "Can not place orders for items you own"

        headers = self.get_success_headers(serializer.data)
        return Response(response_data, status=resp_status, headers=headers)

    def record_failure(self, serializer, error):
        "Save a refused checkout to FailedOrder. Never lets a logging problem change the buyer's response"
        try:
            codes = error.get_codes()
            code = codes.get("detail") if isinstance(codes, dict) else None
            if isinstance(code, list):
                code = code[0] if code else None
            if code not in dict(FailedOrder.REASONS):
                return  # not a checkout failure we track (e.g. a malformed request)

            detail = error.detail.get("detail", "") if isinstance(error.detail, dict) else ""
            prices = self.attempt["prices"]
            items = [
                {
                    "product": item["id"].id,
                    "name": item["id"].name,
                    "quantity": item["quantity"],
                    "price": prices.get(item["id"].id, item["id"].price),
                }
                for item in merge_payload(serializer.validated_data)
            ]
            user = self.request.user
            user.refresh_from_db(fields=["account_balance"])
            FailedOrder.objects.create(
                user=user,
                reason=code,
                detail=str(detail)[:255],
                amount=self.attempt["amount"],
                balance=user.account_balance,
                discount_code=self.request.query_params.get("discount", "").strip().upper()[:20],
                items=items,
            )
        except Exception as e:
            sentry_sdk.capture_exception(e)

    def perform_create(self, serializer) -> tuple[bool, object, list[int]]:
        "Create both an Order and also associate the Order with the respective Items"

        order_items = serializer.validated_data

        products = []
        prices = {}
        stores = {}  # business id -> business
        store_amounts = {}  # business id -> what the buyer pays that store
        discount = self.discount

        forbidden_ids = []

        order_items = merge_payload(order_items)
        for item in order_items:
            # item["id"] holds the product instance due to the serialization field in order_serializers
            product = item["id"]
            # if this user has the business associated with this product, ignore the product
            if product.business.owner_id == self.request.user.pk:
                forbidden_ids.append(product.id)
                continue
            products.append(product.id)
            price = product.price
            if discount and product.business_id == discount.business_id:
                price = round(price * (100 - discount.percent) / 100, 2)
            prices[product.id] = price
            # prices are still floats; add up exact Decimals, as these amounts move between balances
            stores[product.business_id] = product.business
            store_amounts[product.business_id] = (
                store_amounts.get(product.business_id, 0) + item["quantity"] * Decimal(str(price))
            )

        if not products:
            return (False, None, forbidden_ids)

        total_charge = sum(store_amounts.values())
        self.attempt.update(amount=total_charge, prices=prices)

        for _ in range(10):
            try:
                with transaction.atomic():
                    # lock the buyer and every seller in one query; pk order keeps concurrent
                    # orders (e.g. two sellers buying from each other) from deadlocking
                    owner_ids = [business.owner_id for business in stores.values()]
                    accounts = {
                        u.pk: u
                        for u in User.objects.select_for_update()
                        .filter(pk__in=[self.request.user.pk, *owner_ids])
                        .order_by("pk")
                    }
                    user = accounts[self.request.user.pk]

                    if user.account_balance < total_charge:
                        raise serializers.ValidationError(
                            {"detail": "Not enough balance"},
                            code=FailedOrder.INSUFFICIENT_BALANCE,
                        )
                    order = Orders.objects.create(
                        order_id=generate_order_id(),
                        user=user,
                        amount=float(total_charge),
                        discount_code=discount.code if discount else "",
                    )

                    user.account_balance -= total_charge
                    user.save(update_fields=["account_balance"])

                    # split the order by store and pay each seller for their part
                    store_orders = {}
                    for business_id, business in stores.items():
                        amount = store_amounts[business_id]
                        store_orders[business_id] = StoreOrder.objects.create(
                            order=order, business=business, amount=amount
                        )
                        seller = accounts[business.owner_id]
                        seller.account_balance += amount
                        seller.save(update_fields=["account_balance"])

                    # lock every product in one query; pk order keeps concurrent orders from deadlocking
                    locked = {
                        p.pk: p
                        for p in ProductItem.objects.select_for_update()
                        .filter(pk__in=products)
                        .order_by("pk")
                    }
                    to_update = []
                    new_items = []
                    for item in order_items:
                        # skip items the buyer isn't allowed to order (their own store)
                        if item["id"].id not in products:
                            continue
                        product = locked[item["id"].pk]
                        if product.quantity < item["quantity"]:
                            raise serializers.ValidationError(
                                {"detail": f"Not enough {product.name} in stock"},
                                code=FailedOrder.OUT_OF_STOCK,
                            )
                        product.quantity -= item["quantity"]
                        to_update.append(product)
                        new_items.append(
                            OrderItems(
                                order=order,
                                store_order=store_orders[product.business_id],
                                product=product,
                                quantity=item["quantity"],
                                price=prices[product.id],
                            )
                        )
                    ProductItem.objects.bulk_update(to_update, ["quantity"])
                    OrderItems.objects.bulk_create(new_items)

                    return (True, order, forbidden_ids)
            except IntegrityError:
                continue
        raise serializers.ValidationError(
            {"detail": "Could not generate unique order id"},
            code=FailedOrder.ORDER_ID_COLLISION,
        )


class MyOrdersView(generics.ListAPIView):
    "Paginated order history for the logged in buyer, newest first"

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = MyOrderSerializer
    pagination_class = StandardPagination

    def get_queryset(self):
        return (
            Orders.objects.filter(user=self.request.user)
            .prefetch_related(
                "orderitems_set__product__business", "orderitems_set__refunds", "store_orders__business"
            )
            .order_by("-time_placed")
        )


class MyOrderDetailView(generics.RetrieveAPIView):
    "One of the logged in buyer's orders; other people's orders 404"

    permission_classes = [permissions.IsAuthenticated]
    serializer_class = MyOrderSerializer
    lookup_field = "order_id"

    def get_queryset(self):
        return Orders.objects.filter(user=self.request.user).prefetch_related(
            "orderitems_set__product__business", "orderitems_set__refunds", "store_orders__business"
        )


class TopUpView(APIView):
    "Add funds to the logged in user's account balance"

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        try:
            amount = Decimal(str(request.data.get("amount", 0)))
            if not amount.is_finite():
                raise InvalidOperation
            amount = amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except (TypeError, ValueError, InvalidOperation):
            raise ValidationError({"detail": "Amount must be a number"})

        if amount <= 0:
            raise ValidationError({"detail": "Amount must be between 1 and 100,000"})

        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)
            user.account_balance += amount
            user.save(update_fields=["account_balance"])

        return Response({"success": True, "account_balance": user.account_balance})


class CheckDiscountView(APIView):
    "Lets the cart preview a discount code before checkout"

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        code = request.query_params.get("code", "").strip().upper()
        discount = (
            Discount.objects.filter(code=code, active=True)
            .select_related("business")
            .first()
        )
        if not code or discount is None:
            return Response(
                {"success": False, "message": "Invalid discount code"},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            {
                "success": True,
                "code": discount.code,
                "percent": discount.percent,
                "business": discount.business.business_name,
            }
        )


class BusinessMixin:
    "Shared lookup for views under admin_store/<business_name>/"

    def get_business(self):
        return get_object_or_404(Business, business_name=self.kwargs["business_name"])


class BusinessOrdersView(BusinessMixin, generics.ListAPIView):
    """
    Paginated orders for one store. ?status=Processing  ?q=order id, customer or product
    The response also carries a `summary` of all the store's orders for the stat cards.
    """

    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = BusinessOrderSerializer
    pagination_class = StandardPagination

    def get_queryset(self):
        orders = StoreOrder.objects.filter(business=self.get_business())

        status_filter = self.request.query_params.get("status")
        if status_filter:
            orders = orders.filter(status=status_filter)
        q = self.request.query_params.get("q", "").strip()
        if q:
            orders = orders.filter(
                Q(order__order_id__icontains=q)
                | Q(order__user__username__icontains=q)
                | Q(order__user__email__icontains=q)
                | Q(items__product__name__icontains=q)
            )

        return (
            orders.distinct()
            .select_related("order__user")
            .prefetch_related("items__product__business")
            .order_by("-order__time_placed")
        )

    def get_summary(self):
        business = self.get_business()
        orders = StoreOrder.objects.filter(business=business)
        summary = {
            "orders": orders.count(),
            "revenue": money(sold_items(business).aggregate(total=REVENUE)["total"]),
        }
        for name in ORDER_STATUSES:
            summary[name.lower()] = orders.filter(status=name).count()
        return summary

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data["summary"] = self.get_summary()
        return response


class BusinessOrderStatusView(BusinessMixin, generics.UpdateAPIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = OrderStatusSerializer
    lookup_field = "order__order_id"
    lookup_url_kwarg = "order_id"

    def get_queryset(self):
        "Only this store's part of the order; other stores' parts keep their own status"
        return StoreOrder.objects.filter(business=self.get_business()).select_related("order")


class BusinessCustomersView(BusinessMixin, APIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]

    def get(self, request, business_name):
        return Response(build_customers(self.get_business()))


class BusinessReportView(BusinessMixin, APIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]

    def get(self, request, business_name):
        try:
            days = int(request.query_params.get("days", 30))
        except ValueError:
            days = 30
        days = min(max(days, 1), 365)
        return Response(build_report(self.get_business(), days))


class DiscountListView(BusinessMixin, generics.ListCreateAPIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = DiscountSerializer

    def get_queryset(self):
        return Discount.objects.filter(business=self.get_business()).order_by(
            "-date_created"
        )

    def perform_create(self, serializer):
        serializer.save(business=self.get_business())


class DiscountDetailView(BusinessMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = DiscountSerializer

    def get_queryset(self):
        return Discount.objects.filter(business=self.get_business())


class StoreAssistantView(BusinessMixin, APIView):
    "AI analyst for the store dashboard. An empty question returns a general briefing"

    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]

    def post(self, request, business_name):
        if not settings.AI_KEY:
            return Response(
                {"detail": "AI is not configured. Set AI_KEY on the server."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        question = str(request.data.get("question", "")).strip()
        if len(question) > 500:
            raise ValidationError({"detail": "Keep questions under 500 characters"})

        try:
            answer = ask_store_assistant(self.get_business(), question)
        except openai.OpenAIError as e:
            print(type(e).__name__, str(e))
            return Response(
                {
                    "detail": "The AI service is unavailable right now. Try again shortly."
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )
        return Response({"answer": answer})


class MyRefundsView(generics.ListCreateAPIView):
    "The logged in buyer's refund history, newest first. POST {order_item, quantity, reason?} to request one"

    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardPagination

    def get_serializer_class(self):
        return CreateRefundSerializer if self.request.method == "POST" else RefundSerializer

    def get_queryset(self):
        return (
            Refunds.objects.filter(user=self.request.user)
            .select_related("business", "order_item__product", "order_item__order")
            .order_by("-created_at", "-pk")
        )


class BusinessRefundsView(BusinessMixin, generics.ListAPIView):
    """
    Paginated refund requests for one store. ?status=Pending
    The response also carries a `summary` of all the store's refunds for the stat cards.
    """

    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]
    serializer_class = BusinessRefundSerializer
    pagination_class = StandardPagination

    def get_queryset(self):
        refunds = Refunds.objects.filter(business=self.get_business())
        status_filter = self.request.query_params.get("status")
        if status_filter:
            refunds = refunds.filter(status=status_filter)
        return refunds.select_related(
            "user", "business", "order_item__product", "order_item__order"
        ).order_by("-created_at", "-pk")

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        refunds = Refunds.objects.filter(business=self.get_business())
        summary = {name.lower(): refunds.filter(status=name).count() for name, _ in Refunds.STATUSES}
        summary["refunded"] = refunds.filter(status=Refunds.ACCEPTED).aggregate(total=Sum("amount"))["total"] or 0
        response.data["summary"] = summary
        return response


class BusinessRefundDetailView(BusinessMixin, APIView):
    "The store's decision on a refund request: PATCH {status: Accepted | Rejected}. It can only be made once"

    permission_classes = [permissions.IsAuthenticated, IsBusinessOwner]

    def patch(self, request, business_name, refund_id):
        decision = request.data.get("status")
        if decision not in (Refunds.ACCEPTED, Refunds.REJECTED):
            raise ValidationError({"detail": "Status must be Accepted or Rejected"})

        with transaction.atomic():
            # locked, so a double click can't pay the buyer twice
            refund = get_object_or_404(
                Refunds.objects.select_for_update(), business=self.get_business(), refund_id=refund_id
            )
            if refund.status != Refunds.PENDING:
                raise ValidationError({"detail": f"This refund was already {refund.status.lower()}"})

            if decision == Refunds.ACCEPTED:
                self.move_money(refund)

            refund.status = decision
            refund.resolved_at = now()
            refund.save(update_fields=["status", "resolved_at"])

        return Response(BusinessRefundSerializer(refund).data)

    def move_money(self, refund):
        "Take the refund from the seller and give it to the buyer. Call inside a transaction"
        # pk order, like checkout, so the two can't deadlock
        accounts = {
            u.pk: u
            for u in User.objects.select_for_update()
            .filter(pk__in=[refund.user_id, refund.business.owner_id])
            .order_by("pk")
        }
        seller = accounts[refund.business.owner_id]
        buyer = accounts[refund.user_id]
        if seller.account_balance < refund.amount:
            raise ValidationError(
                {"detail": "Your account balance is too low to pay this refund. Add funds and try again"}
            )
        seller.account_balance -= refund.amount
        seller.save(update_fields=["account_balance"])
        buyer.account_balance += refund.amount
        buyer.save(update_fields=["account_balance"])

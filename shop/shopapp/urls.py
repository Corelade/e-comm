from django.conf import settings
from django.urls import path
from . import views

urlpatterns = [
    path("", views.IndexView.as_view(), name="home"),
    path("auth/login/", views.LoginView.as_view(), name="login"),
    path("auth/register/", views.RegisterView.as_view(), name="register"),
    path("auth/logout/", views.LogoutView.as_view(), name="logout"),
    path("auth/forgot-password/", views.ForgotPasswordView.as_view(), name="forgot-password"),
    path("auth/reset-password/", views.ResetPasswordView.as_view(), name="reset-password"),
    path(
        "create-business/", views.CreateBusinessView.as_view(), name="create-business"
    ),
    path(
        "admin_store/<str:business_name>",
        views.AdminBusinessView.as_view(),
        name="admin-dashboard",
    ),
    path(
        "admin_store/<str:business_name>/create-product",
        views.CreateProductView.as_view(),
        name="create-product",
    ),
    path(
        "admin_store/<str:business_name>/<int:pk>",
        views.ProductViewDetail.as_view(),
        name="product-detail",
    ),
    path(
        "admin_store/<str:business_name>/orders",
        views.BusinessOrdersView.as_view(),
        name="business-orders",
    ),
    path(
        "admin_store/<str:business_name>/orders/<str:order_id>",
        views.BusinessOrderStatusView.as_view(),
        name="business-order-status",
    ),
    path(
        "admin_store/<str:business_name>/refunds",
        views.BusinessRefundsView.as_view(),
        name="business-refunds",
    ),
    path(
        "admin_store/<str:business_name>/refunds/<str:refund_id>",
        views.BusinessRefundDetailView.as_view(),
        name="business-refund-detail",
    ),
    path(
        "admin_store/<str:business_name>/customers",
        views.BusinessCustomersView.as_view(),
        name="business-customers",
    ),
    path(
        "admin_store/<str:business_name>/reports",
        views.BusinessReportView.as_view(),
        name="business-reports",
    ),
    path(
        "admin_store/<str:business_name>/discounts",
        views.DiscountListView.as_view(),
        name="business-discounts",
    ),
    path(
        "admin_store/<str:business_name>/discounts/<int:pk>",
        views.DiscountDetailView.as_view(),
        name="business-discount-detail",
    ),
    path(
        "admin_store/<str:business_name>/assistant",
        views.StoreAssistantView.as_view(),
        name="store-assistant",
    ),
    path("products/", views.ProductListView.as_view(), name="products"),
    path("products/<int:pk>/", views.ProductDetailView.as_view(), name="product-page"),
    path("products/<int:pk>/reviews", views.ProductReviewsView.as_view(), name="product-reviews"),
    path("orders/", views.MyOrdersView.as_view(), name="my-orders"),
    path("orders/<str:order_id>", views.MyOrderDetailView.as_view(), name="my-order-detail"),
    path("refunds/", views.MyRefundsView.as_view(), name="my-refunds"),
    path("wishlist/", views.WishlistView.as_view(), name="wishlist"),
    path("wishlist/<int:pk>", views.WishlistItemView.as_view(), name="wishlist-item"),
    path("account/top-up", views.TopUpView.as_view(), name="top-up"),
    path("discounts/check", views.CheckDiscountView.as_view(), name="check-discount"),
    path(
        "products/place-order",
        views.PlaceOrderView.as_view(),
        name="place-order",
    ),
]

# Sentry test route: raises ZeroDivisionError on purpose. Only exposed in debug mode.
# (settings.DEBUG is read from .env as a string, so compare its text, not its truthiness.)
if str(settings.DEBUG).lower() in ("1", "true", "yes", "on"):
    urlpatterns.append(path("sentry-debug/", views.trigger_error))

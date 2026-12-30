import unittest.mock
from decimal import Decimal
from django.test import override_settings
from django.urls import reverse
from rest_framework import status

from shopapp.models import Business, ProductItem, Orders, OrderItems, StoreOrder, Discount, Review
from shopapp.tests.test_business import BaseTestClass


class StoreTestClass(BaseTestClass):
    "kolade owns the store, motun buys from it"

    def setUp(self):
        super().setUp()
        self.name = self.business.business_name
        self.pepsi = ProductItem.objects.create(business=self.business, name="pepsi", price=100, quantity=10)
        self.coke = ProductItem.objects.create(business=self.business, name="coke", price=50, quantity=10)

        self.motun.account_balance = 10000
        self.motun.save(update_fields=["account_balance"])
        self.motun_client.force_authenticate(self.motun)

    def place_order(self, items, discount=""):
        url = reverse("place-order")
        if discount:
            url += f"?discount={discount}"
        return self.motun_client.post(url, data=items, format="json")


class CheckoutTest(StoreTestClass):
    def test_records_price_paid(self):
        response = self.place_order([{"id": self.pepsi.id, "quantity": 2}])
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(OrderItems.objects.get().price, 100)

        self.pepsi.refresh_from_db()
        self.assertEqual(self.pepsi.quantity, 8)

    def test_discount_applies_to_owning_store_only(self):
        other_store = Business.objects.create(owner=self.kunle, business_name="Other")
        fanta = ProductItem.objects.create(business=other_store, name="fanta", price=100, quantity=5)
        Discount.objects.create(business=self.business, code="SAVE10", percent=10)

        response = self.place_order(
            [{"id": self.pepsi.id, "quantity": 1}, {"id": fanta.id, "quantity": 1}],
            discount="save10",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        order = Orders.objects.get()
        self.assertEqual(order.amount, 190)
        self.assertEqual(order.discount_code, "SAVE10")

        self.motun.refresh_from_db()
        self.assertEqual(self.motun.account_balance, 10000 - 190)

    def test_invalid_discount(self):
        Discount.objects.create(business=self.business, code="OLD", percent=10, active=False)
        response = self.place_order([{"id": self.pepsi.id, "quantity": 1}], discount="OLD")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Orders.objects.exists())

    def test_not_enough_stock(self):
        response = self.place_order([{"id": self.pepsi.id, "quantity": 11}])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.pepsi.refresh_from_db()
        self.assertEqual(self.pepsi.quantity, 10)

    def test_own_items_keep_their_stock(self):
        other_store = Business.objects.create(owner=self.motun, business_name="Motun Store")
        own = ProductItem.objects.create(business=other_store, name="water", price=10, quantity=5)

        response = self.place_order([{"id": self.pepsi.id, "quantity": 1}, {"id": own.id, "quantity": 2}])
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        own.refresh_from_db()
        self.assertEqual(own.quantity, 5)

    def test_my_orders(self):
        self.place_order([{"id": self.pepsi.id, "quantity": 1}])
        response = self.motun_client.get(reverse("my-orders"))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["results"][0]["items"][0]["product"], "pepsi")

    def test_my_order_detail(self):
        self.place_order([{"id": self.pepsi.id, "quantity": 2}])
        order_id = Orders.objects.get().order_id
        url = reverse("my-order-detail", args=[order_id])

        data = self.motun_client.get(url).json()
        self.assertEqual(data["order_id"], order_id)
        self.assertEqual(data["items"][0]["product_id"], self.pepsi.id)
        # someone else's order is not found
        self.assertEqual(self.kolade_client.get(url).status_code, status.HTTP_404_NOT_FOUND)


class StoreOrderTest(StoreTestClass):
    "motun buys from two stores in one order: kolade's and kunle's"

    def setUp(self):
        super().setUp()
        self.other = Business.objects.create(owner=self.kunle, business_name="Other")
        self.fanta = ProductItem.objects.create(business=self.other, name="fanta", price=70, quantity=5)
        self.kunle_client.force_authenticate(self.kunle)
        self.items = [
            {"id": self.pepsi.id, "quantity": 2},
            {"id": self.coke.id, "quantity": 1},
            {"id": self.fanta.id, "quantity": 1},
        ]

    def balances(self):
        users = [self.motun, self.kolade, self.kunle]
        for user in users:
            user.refresh_from_db()
        return [user.account_balance for user in users]

    def set_status(self, client, business, new_status):
        url = reverse("business-order-status", kwargs={
            "business_name": business.business_name, "order_id": Orders.objects.get().order_id,
        })
        return client.patch(url, data={"status": new_status})

    def test_order_is_split_and_sellers_credited(self):
        self.assertEqual(self.place_order(self.items).status_code, status.HTTP_201_CREATED)

        parts = {p.business_id: p for p in StoreOrder.objects.all()}
        self.assertEqual(len(parts), 2)
        self.assertEqual(parts[self.business.id].amount, 250)
        self.assertEqual(parts[self.other.id].amount, 70)
        self.assertEqual(parts[self.business.id].items.count(), 2)
        self.assertEqual(parts[self.other.id].items.get().product, self.fanta)
        self.assertEqual(self.balances(), [10000 - 320, 250, 70])

    def test_seller_credited_the_discounted_price(self):
        ProductItem.objects.filter(pk=self.pepsi.pk).update(price=99)
        Discount.objects.create(business=self.business, code="SAVE15", percent=15)
        self.place_order([{"id": self.pepsi.id, "quantity": 3}, {"id": self.fanta.id, "quantity": 1}], discount="SAVE15")
        credited = Decimal("252.45")  # 3 x 84.15
        self.assertEqual(self.balances(), [10000 - 70 - credited, credited, 70])

    def test_nobody_credited_when_checkout_fails(self):
        self.items[2]["quantity"] = 6  # kunle only has 5
        self.assertEqual(self.place_order(self.items).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.balances(), [10000, 0, 0])
        self.assertFalse(StoreOrder.objects.exists())

    def test_own_items_are_not_paid_for(self):
        response = self.kolade_client.post(reverse("place-order"), data=[{"id": self.pepsi.id, "quantity": 1}], format="json")
        self.assertEqual(response.status_code, status.HTTP_406_NOT_ACCEPTABLE)
        self.assertEqual(self.balances(), [10000, 0, 0])

    def test_status_is_per_store(self):
        self.place_order(self.items)
        self.assertEqual(self.set_status(self.kolade_client, self.business, "Shipped").status_code, status.HTTP_200_OK)

        def seen_by(client, business):
            url = reverse("business-orders", kwargs={"business_name": business.business_name})
            return client.get(url).json()

        self.assertEqual(seen_by(self.kolade_client, self.business)["results"][0]["status"], "Shipped")
        other = seen_by(self.kunle_client, self.other)
        self.assertEqual(other["results"][0]["status"], "Processing")
        self.assertEqual((other["results"][0]["total"], len(other["results"][0]["items"])), (70, 1))
        self.assertEqual((other["summary"]["processing"], other["summary"]["shipped"]), (1, 0))

        data = self.motun_client.get(reverse("my-orders")).json()["results"][0]
        self.assertEqual(data["status"], "Partially shipped")
        self.assertCountEqual(data["stores"], [
            {"business": self.name, "status": "Shipped"}, {"business": "Other", "status": "Processing"},
        ])

    def test_overall_status(self):
        self.place_order(self.items)
        steps = [
            (self.kolade_client, self.business, "Delivered", "Partially shipped"),
            (self.kunle_client, self.other, "Shipped", "Shipped"),
            (self.kunle_client, self.other, "Delivered", "Delivered"),
            (self.kunle_client, self.other, "Processing", "Partially shipped"),
            (self.kolade_client, self.business, "Processing", "Processing"),
        ]
        for client, business, new_status, overall in steps:
            self.assertEqual(self.set_status(client, business, new_status).status_code, status.HTTP_200_OK)
            self.assertEqual(Orders.objects.get().status, overall)

    def test_stores_cannot_touch_each_others_part(self):
        self.place_order(self.items)
        self.assertEqual(self.set_status(self.kolade_client, self.other, "Shipped").status_code, status.HTTP_403_FORBIDDEN)
        # the overall status is worked out, not something a store can choose
        response = self.set_status(self.kolade_client, self.business, "Partially shipped")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class BusinessOrdersTest(StoreTestClass):
    def setUp(self):
        super().setUp()
        self.place_order([{"id": self.pepsi.id, "quantity": 2}, {"id": self.coke.id, "quantity": 1}])
        self.order = Orders.objects.get()

    def test_list_orders(self):
        response = self.kolade_client.get(reverse("business-orders", kwargs={"business_name": self.name}))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(data["results"][0]["total"], 250)
        self.assertEqual(data["results"][0]["customer"], "motun")
        self.assertEqual(data["summary"], {"orders": 1, "revenue": 250, "processing": 1, "shipped": 0, "delivered": 0})

    def test_filter_and_paginate_orders(self):
        for _ in range(3):
            self.place_order([{"id": self.coke.id, "quantity": 1}])
        url = reverse("business-orders", kwargs={"business_name": self.name})

        data = self.kolade_client.get(url + "?page_size=2").json()
        self.assertEqual((data["count"], len(data["results"])), (4, 2))
        self.assertIsNotNone(data["next"])

        StoreOrder.objects.filter(order=self.order).update(status="Shipped")
        data = self.kolade_client.get(url + "?status=Shipped").json()
        self.assertEqual([o["order_id"] for o in data["results"]], [self.order.order_id])
        self.assertEqual(data["summary"]["orders"], 4)  # summary ignores filters

        data = self.kolade_client.get(url + "?q=pepsi").json()
        self.assertEqual(data["count"], 1)

    def test_update_status(self):
        url = reverse("business-order-status", kwargs={"business_name": self.name, "order_id": self.order.order_id})
        response = self.kolade_client.patch(url, data={"status": "Shipped"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, "Shipped")

        response = self.kolade_client.patch(url, data={"status": "Lost"})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_buyer_cannot_see_store_orders(self):
        response = self.motun_client.get(reverse("business-orders", kwargs={"business_name": self.name}))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_customers(self):
        response = self.kolade_client.get(reverse("business-customers", kwargs={"business_name": self.name}))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()[0]["spent"], 250)
        self.assertEqual(response.json()[0]["orders"], 1)

    def test_report(self):
        response = self.kolade_client.get(reverse("business-reports", kwargs={"business_name": self.name}) + "?days=7")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data["revenue"], 250)
        self.assertEqual(data["units"], 3)
        self.assertEqual(len(data["daily"]), 7)
        self.assertEqual(data["daily"][-1]["revenue"], 250)
        self.assertEqual(data["top_products"][0]["name"], "pepsi")


class DiscountTest(StoreTestClass):
    def test_create_and_toggle(self):
        url = reverse("business-discounts", kwargs={"business_name": self.name})
        response = self.kolade_client.post(url, data={"code": " summer20 ", "percent": 20})
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json()["code"], "SUMMER20")

        response = self.kolade_client.post(url, data={"code": "SUMMER20", "percent": 5})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        detail = reverse("business-discount-detail", kwargs={"business_name": self.name, "pk": Discount.objects.get().pk})
        response = self.kolade_client.patch(detail, data={"active": False})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(Discount.objects.get().active)

    def test_percent_limits(self):
        url = reverse("business-discounts", kwargs={"business_name": self.name})
        response = self.kolade_client.post(url, data={"code": "FREE", "percent": 100})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_check_code(self):
        Discount.objects.create(business=self.business, code="SAVE10", percent=10)
        response = self.motun_client.get(reverse("check-discount") + "?code=save10")
        self.assertEqual(response.json()["percent"], 10)
        response = self.motun_client.get(reverse("check-discount") + "?code=nope")
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class TopUpTest(StoreTestClass):
    def test_top_up(self):
        response = self.motun_client.post(reverse("top-up"), data={"amount": 500})
        self.assertEqual(response.json()["account_balance"], 10500)

        response = self.motun_client.post(reverse("top-up"), data={"amount": -5})
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class AssistantTest(StoreTestClass):
    def setUp(self):
        super().setUp()
        self.url = reverse("store-assistant", kwargs={"business_name": self.name})

    @override_settings(AI_KEY="")
    def test_not_configured(self):
        response = self.kolade_client.post(self.url, data={"question": "hi"})
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    @override_settings(AI_KEY="test-key")
    def test_answer(self):
        with unittest.mock.patch("shopapp.ai.OpenAI") as client:
            create = client.return_value.chat.completions.create
            create.return_value.choices = [unittest.mock.Mock(message=unittest.mock.Mock(content="Restock pepsi"))]
            response = self.kolade_client.post(self.url, data={"question": "What should I restock?"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["answer"], "Restock pepsi")
        prompt = create.call_args.kwargs["messages"][1]["content"]
        self.assertIn("pepsi | $100 | 10", prompt)
        self.assertIn("What should I restock?", prompt)

    @override_settings(AI_KEY="test-key")
    def test_owner_only(self):
        response = self.motun_client.post(self.url, data={})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


class ProductListTest(StoreTestClass):
    def setUp(self):
        super().setUp()
        other = Business.objects.create(owner=self.kunle, business_name="Fizz Corner")
        self.fanta = ProductItem.objects.create(business=other, name="fanta", price=70, quantity=0)
        ProductItem.objects.create(business=other, name="gone", price=1, quantity=5, deleted=True)
        self.url = reverse("products")

    def names(self, query=""):
        return [p["name"] for p in self.client.get(self.url + query).json()["results"]]

    def test_public_and_paginated(self):
        response = self.client.get(self.url + "?page_size=1", HTTP_AUTHORIZATION="Token stale")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["count"], 2)  # sold out fanta is hidden
        self.assertEqual(len(response.json()["results"]), 1)

    def test_search_sort_and_stock(self):
        self.fanta.quantity = 3
        self.fanta.save()
        self.assertEqual(self.names("?q=fizz"), ["fanta"])
        self.assertEqual(self.names("?sort=price-desc"), ["pepsi", "fanta", "coke"])
        self.assertEqual(self.names("?store=Fizz Corner"), ["fanta"])
        self.assertEqual(self.names(f"?store={self.name}&exclude={self.pepsi.id}"), ["coke"])
        self.fanta.quantity = 0
        self.fanta.save()
        self.assertEqual(self.names("?in_stock=1&sort=name"), ["coke", "pepsi"])

    def test_ids(self):
        self.assertEqual(self.names(f"?ids={self.coke.id},{self.pepsi.id},x"), ["pepsi", "coke"])
        # sold out items drop out, so the cart can flag them as unavailable
        self.assertEqual(self.names(f"?ids={self.fanta.id}"), [])

    def test_index_stats(self):
        data = self.client.get(reverse("home")).json()
        self.assertEqual(data["stats"], {"products": 2, "cheapest": 50})  # sold out fanta isn't listed


class ReviewTest(StoreTestClass):
    def setUp(self):
        super().setUp()
        self.url = reverse("product-reviews", args=[self.pepsi.id])
        self.page = reverse("product-page", args=[self.pepsi.id])

    def review(self, client, rating=5, comment="lovely"):
        return client.post(self.url, {"rating": rating, "comment": comment}, format="json")

    def test_only_buyers_can_review(self):
        self.assertEqual(self.review(self.motun_client).status_code, status.HTTP_403_FORBIDDEN)
        self.place_order([{"id": self.pepsi.id, "quantity": 1}])
        self.assertEqual(self.review(self.motun_client).status_code, status.HTTP_201_CREATED)

    def test_owner_cannot_review(self):
        self.assertEqual(self.review(self.kolade_client).status_code, status.HTTP_403_FORBIDDEN)

    def test_reviewing_again_updates(self):
        self.place_order([{"id": self.pepsi.id, "quantity": 1}])
        self.review(self.motun_client, 2)
        response = self.review(self.motun_client, 4, "better now")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(Review.objects.get().rating, 4)

    def test_rating_range(self):
        self.place_order([{"id": self.pepsi.id, "quantity": 1}])
        self.assertEqual(self.review(self.motun_client, 6).status_code, status.HTTP_400_BAD_REQUEST)

    def test_product_page(self):
        self.place_order([{"id": self.pepsi.id, "quantity": 1}])
        self.review(self.motun_client, 4)

        data = self.client.get(self.page).json()
        self.assertEqual(data["rating"], 4)
        self.assertEqual(data["review_count"], 1)
        self.assertEqual(data["rating_breakdown"]["4"], 1)
        self.assertFalse(data["can_review"])

        data = self.motun_client.get(self.page).json()
        self.assertTrue(data["can_review"])
        self.assertEqual(data["my_review"]["rating"], 4)

        reviews = self.client.get(self.url).json()
        self.assertEqual(reviews["count"], 1)

    def test_deleted_product_404(self):
        self.pepsi.deleted = True
        self.pepsi.save()
        self.assertEqual(self.client.get(self.page).status_code, status.HTTP_404_NOT_FOUND)

    def listed(self, product):
        results = self.client.get(reverse("products")).json()["results"]
        return next(p for p in results if p["id"] == product.id)

    def test_stored_rating_follows_reviews(self):
        "ProductItem.rating/review_count update on review create, change and delete"
        self.assertEqual((self.listed(self.pepsi)["rating"], self.listed(self.pepsi)["review_count"]), (None, 0))

        self.place_order([{"id": self.pepsi.id, "quantity": 1}])
        self.review(self.motun_client, 2)
        Review.objects.create(product=self.pepsi, user=self.kolade, rating=5)  # second reviewer
        self.assertEqual((self.listed(self.pepsi)["rating"], self.listed(self.pepsi)["review_count"]), (3.5, 2))

        self.review(self.motun_client, 4)  # changing a review
        self.assertEqual(self.listed(self.pepsi)["rating"], 4.5)

        Review.objects.filter(user=self.kolade).delete()
        self.assertEqual((self.listed(self.pepsi)["rating"], self.listed(self.pepsi)["review_count"]), (4.0, 1))
        self.assertEqual(self.listed(self.coke)["review_count"], 0)  # other products untouched

    def test_deferred_ratings_after_bulk_create(self):
        from shopapp.ratings import deferred_ratings

        with deferred_ratings():
            Review.objects.bulk_create([Review(product=self.coke, user=self.motun, rating=3)])
        self.coke.refresh_from_db()
        self.assertEqual((self.coke.rating, self.coke.review_count), (3.0, 1))

    def test_rating_cannot_be_written(self):
        "Sellers can't fake their rating through the product edit endpoint"
        url = reverse("product-detail", args=[self.name, self.pepsi.id])
        self.kolade_client.patch(url, {"rating": 5, "review_count": 999}, format="json")
        self.pepsi.refresh_from_db()
        self.assertEqual((self.pepsi.rating, self.pepsi.review_count), (None, 0))


class WishlistTest(StoreTestClass):
    def setUp(self):
        super().setUp()
        self.url = reverse("wishlist")

    def test_add_list_remove(self):
        self.pepsi.quantity = 0  # sold out items can still be saved
        self.pepsi.save()
        self.assertEqual(self.motun_client.post(self.url, {"product": self.pepsi.id}).status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.motun_client.post(self.url, {"product": self.pepsi.id}).status_code, status.HTTP_200_OK)

        names = [p["name"] for p in self.motun_client.get(self.url).json()["results"]]
        self.assertEqual(names, ["pepsi"])
        self.assertTrue(self.motun_client.get(reverse("product-page", args=[self.pepsi.id])).json()["in_wishlist"])

        response = self.motun_client.delete(reverse("wishlist-item", args=[self.pepsi.id]))
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(self.motun_client.get(self.url).json()["count"], 0)

    def test_login_required(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_missing_product(self):
        response = self.motun_client.post(self.url, {"product": 9999})
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

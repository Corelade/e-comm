from decimal import Decimal

from django.urls import reverse
from rest_framework import status

from shopapp.models import Business, Discount, OrderItems, ProductItem, Refunds
from shopapp.tests.test_store import StoreTestClass


class RefundTest(StoreTestClass):
    "motun buys 3 pepsi (kolade's store) and 1 fanta (kunle's store) in one order"

    def setUp(self):
        super().setUp()
        self.kunle_client.force_authenticate(self.kunle)
        self.other = Business.objects.create(owner=self.kunle, business_name="Other")
        fanta = ProductItem.objects.create(business=self.other, name="fanta", price=70, quantity=5)
        self.place_order([{"id": self.pepsi.id, "quantity": 3}, {"id": fanta.id, "quantity": 1}])
        self.item = OrderItems.objects.get(product=self.pepsi)
        self.fanta_item = OrderItems.objects.get(product=fanta)

    def request_refund(self, quantity=1, item=None, client=None, **extra):
        data = {"order_item": (item or self.item).pk, "quantity": quantity, **extra}
        return (client or self.motun_client).post(reverse("my-refunds"), data=data, format="json")

    def decide(self, refund_id, decision, client=None, business=None):
        url = reverse("business-refund-detail", args=[(business or self.business).business_name, refund_id])
        return (client or self.kolade_client).patch(url, data={"status": decision}, format="json")

    def seller_list(self, client, business, query=""):
        return client.get(reverse("business-refunds", args=[business.business_name]) + query)

    def balances(self):
        for user in (self.motun, self.kolade, self.kunle):
            user.refresh_from_db()
        return [self.motun.account_balance, self.kolade.account_balance, self.kunle.account_balance]

    def test_request_shows_on_the_right_sellers_page(self):
        before = self.balances()
        response = self.request_refund(2, reason="Flat")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual((response.json()["status"], response.json()["amount"]), ("Pending", 200))
        self.assertEqual(self.balances(), before)  # nothing moves until the seller accepts

        data = self.seller_list(self.kolade_client, self.business).json()
        row = data["results"][0]
        self.assertEqual((row["customer"], row["product"], row["reason"]), ("motun", "pepsi", "Flat"))
        self.assertEqual(data["summary"]["pending"], 1)
        self.assertEqual(self.seller_list(self.kunle_client, self.other).json()["count"], 0)
        self.assertEqual(self.seller_list(self.kunle_client, self.business).status_code, status.HTTP_403_FORBIDDEN)

    def test_reason_is_optional(self):
        self.assertEqual(self.request_refund().status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.request_refund(reason=None).status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.request_refund(reason="").status_code, status.HTTP_201_CREATED)

    def test_accept_moves_the_money_once(self):
        refund_id = self.request_refund(3).json()["refund_id"]
        response = self.decide(refund_id, "Accepted")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(response.json()["resolved_at"])
        after = [Decimal(10000 - 70), 0, 70]
        self.assertEqual(self.balances(), after)

        for decision in ("Accepted", "Rejected"):
            self.assertEqual(self.decide(refund_id, decision).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.request_refund(1).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.balances(), after)
        self.assertEqual(Refunds.objects.count(), 1)

        summary = self.seller_list(self.kolade_client, self.business, "?status=Pending").json()
        self.assertEqual((summary["count"], summary["summary"]["accepted"], summary["summary"]["refunded"]), (0, 1, 300))

    def test_reject_moves_nothing_and_allows_another_request(self):
        before = self.balances()
        refund_id = self.request_refund(3).json()["refund_id"]
        self.assertEqual(self.request_refund(1).status_code, status.HTTP_400_BAD_REQUEST)  # one is pending
        self.assertEqual(self.decide(refund_id, "Rejected").status_code, status.HTTP_200_OK)
        self.assertEqual(self.balances(), before)
        self.assertEqual(self.decide(refund_id, "Accepted").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.request_refund(3).status_code, status.HTTP_201_CREATED)

    def test_cannot_refund_more_than_was_bought(self):
        for quantity in (0, -1, 4):
            self.assertEqual(self.request_refund(quantity).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.request_refund(2).status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.request_refund(2).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.request_refund(1).status_code, status.HTTP_201_CREATED)

    def test_refunds_the_discounted_price(self):
        ProductItem.objects.filter(pk=self.coke.pk).update(price=99)
        Discount.objects.create(business=self.business, code="SAVE15", percent=15)
        self.place_order([{"id": self.coke.id, "quantity": 3}], discount="SAVE15")
        response = self.request_refund(3, item=OrderItems.objects.get(product=self.coke))
        self.assertEqual(Refunds.objects.get().amount, Decimal("252.45"))
        self.assertEqual(response.json()["amount"], 252.45)

    def test_seller_without_enough_balance(self):
        refund_id = self.request_refund(3).json()["refund_id"]
        self.kolade.account_balance = 299
        self.kolade.save(update_fields=["account_balance"])
        before = self.balances()
        response = self.decide(refund_id, "Accepted")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("too low", response.json()["detail"])
        self.assertEqual(self.balances(), before)
        self.assertEqual(Refunds.objects.get().status, Refunds.PENDING)

    def test_only_the_buyer_can_request(self):
        self.assertEqual(self.request_refund(client=self.kunle_client).status_code, status.HTTP_400_BAD_REQUEST)
        self.motun_client.force_authenticate(None)
        self.assertEqual(self.request_refund().status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertFalse(Refunds.objects.exists())

    def test_only_the_items_seller_can_decide(self):
        refund_id = self.request_refund(1).json()["refund_id"]
        self.assertEqual(self.decide(refund_id, "Accepted", self.kunle_client).status_code, status.HTTP_403_FORBIDDEN)
        response = self.decide(refund_id, "Accepted", self.kunle_client, self.other)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.decide(refund_id, "Accepted", self.motun_client).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.decide(refund_id, "Pending").status_code, status.HTTP_400_BAD_REQUEST)

    def test_buyer_history(self):
        self.request_refund(1)
        self.request_refund(1, item=self.fanta_item)
        data = self.motun_client.get(reverse("my-refunds")).json()
        self.assertEqual([r["product"] for r in data["results"]], ["fanta", "pepsi"])
        self.assertEqual(self.kunle_client.get(reverse("my-refunds")).json()["count"], 0)

    def test_order_shows_what_can_still_be_refunded(self):
        self.request_refund(2)
        url = reverse("my-order-detail", args=[self.item.order.order_id])
        items = {i["product"]: i for i in self.motun_client.get(url).json()["items"]}
        self.assertEqual((items["pepsi"]["id"], items["pepsi"]["refundable"]), (self.item.pk, 1))
        self.assertEqual(items["pepsi"]["refunds"][0]["status"], "Pending")
        self.assertEqual((items["fanta"]["refundable"], items["fanta"]["refunds"]), (1, []))

    def revenue(self, business=None, client=None):
        "Every place a seller sees revenue: orders page, report, its chart, best sellers and customers"
        def get(name):
            return (client or self.kolade_client).get(
                reverse(name, args=[(business or self.business).business_name])
            ).json()
        report = get("business-reports")
        return [
            get("business-orders")["summary"]["revenue"],
            report["revenue"],
            sum(d["revenue"] for d in report["daily"]),
            sum(p["revenue"] for p in report["top_products"]),
            sum(c["spent"] for c in get("business-customers")),
        ]

    def test_only_accepted_refunds_lower_revenue(self):
        rejected = self.request_refund(1).json()["refund_id"]
        self.assertEqual(self.revenue(), [300] * 5)  # pending
        self.decide(rejected, "Rejected")
        self.assertEqual(self.revenue(), [300] * 5)

        # two refunds on one item must not count the sale twice
        for expected in (200, 100):
            self.decide(self.request_refund(1).json()["refund_id"], "Accepted")
            self.assertEqual(self.revenue(), [expected] * 5)
        self.assertEqual(self.revenue(self.other, self.kunle_client), [70] * 5)

        self.decide(self.request_refund(1).json()["refund_id"], "Accepted")
        self.assertEqual(self.revenue(), [0] * 5)

    def test_full_refund_of_a_discounted_item_leaves_zero(self):
        ProductItem.objects.filter(pk=self.coke.pk).update(price=99)
        Discount.objects.create(business=self.business, code="SAVE15", percent=15)
        self.place_order([{"id": self.coke.id, "quantity": 3}], discount="SAVE15")
        item = OrderItems.objects.get(product=self.coke)
        self.decide(self.request_refund(3, item=item).json()["refund_id"], "Accepted")
        self.assertEqual(self.revenue(), [300] * 5)

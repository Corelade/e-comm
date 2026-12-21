import unittest
import unittest.mock
from decimal import Decimal
from shopapp.models import User, Business, ProductItem, Orders, FailedOrder
from django.urls import reverse
from rest_framework.test import APITestCase, APIClient
from rest_framework import status
from django.core.exceptions import ValidationError


import logging

# logging.basicConfig(level=logging.INFO)


class BaseTestClass(APITestCase):
    def setUp(self):
        self.kolade = User.objects.create_user(
            username="kolade", email="kolade@me.com", password="top_password"
        )
        self.motun = User.objects.create_user(
            username="motun", email="mo@gmail.com", password="mospass"
        )
        self.kunle = User.objects.create_user(
            username="kunle", email="kun@gmail.com", password="kuspass"
        )
        self.business = Business.objects.create(
            owner=self.kolade, business_name="Random Business"
        )
        self.data = {"name": "Pepsi", "price": 100}

        self.kolade_client = APIClient()
        self.motun_client = APIClient()
        self.kunle_client = APIClient()

        self.kolade_client.force_authenticate(self.kolade)


@unittest.skip(reason="working")
class AdminBusinessTest(BaseTestClass):
    def setUp(self):
        super().setUp()

        self.url = reverse(
            "admin-dashboard", kwargs={"business_name": self.business.business_name}
        )

    def test_unauthenticated_user_request(self):
        response = self.motun_client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_unauthorised_user_request(self):
        self.motun_client.force_authenticate(user=self.motun)
        response = self.motun_client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_authorised_user_request(self):
        response = self.kolade_client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)


@unittest.skip(reason="working")
class CreateProductTest(BaseTestClass):

    def setUp(self) -> None:
        super().setUp()

        self.url = reverse(
            "create-product", kwargs={"business_name": self.business.business_name}
        )
        self.data_two = {"name": "Pepsi", "price": 200}

    def test_unauthorised_create_product(self):
        self.motun_client.force_authenticate(user=self.motun)
        response = self.motun_client.post(self.url, data=self.data)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_authorised_create_product(self):
        response = self.kolade_client.post(self.url, data=self.data)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(ProductItem.objects.filter(name=self.data["name"]).exists())

    def test_unique_create_product(self):
        self.kolade_client.post(self.url, data=self.data)
        response_two = self.kolade_client.post(self.url, data=self.data_two)
        self.assertEqual(response_two.status_code, status.HTTP_400_BAD_REQUEST)


@unittest.skip(reason="working")
class ModifyProductTest(BaseTestClass):

    def setUp(self):
        super().setUp()

        self.create_url = reverse(
            "create-product", kwargs={"business_name": self.business.business_name}
        )

        self.response = self.kolade_client.post(self.create_url, data=self.data)

        self.url = reverse(
            "product-detail",
            kwargs={
                "business_name": self.business.business_name,
                "pk": self.business.pk,
            },
        )

    def test_destroy(self):
        response = self.kolade_client.delete(self.url)
        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)

    def test_multiple_destroy_same_item(self):
        self.kolade_client.delete(self.url)
        response = self.kolade_client.delete(self.url)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_unauthorised_destroy_item(self):
        self.motun_client.force_authenticate(user=self.motun)
        response = self.motun_client.delete(self.url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_update_item(self):
        self.data = {"price": "300"}
        response = self.kolade_client.patch(self.url, data=self.data)
        self.assertEqual(response.status_code, status.HTTP_200_OK)


# @unittest.skip(reason="working")
class PlaceOrderTest(BaseTestClass):
    def setUp(self):
        super().setUp()

        self.motun.account_balance = 10000
        self.motun.save(update_fields=["account_balance"])

        self.data = [
            {"name": "Pepsi", "price": 100, "quantity": 5},
            {"name": "Coke", "price": 100, "quantity": 5},
            {"name": "7up", "price": 100, "quantity": 5},
        ]
        self.place_order_url = reverse("place-order")

        self.motun_client.force_authenticate(user=self.motun)
        self.url = reverse(
            "create-product", kwargs={"business_name": self.business.business_name}
        )

        # seed database with few products
        self.products = []
        for product in self.data:
            response = self.kolade_client.post(self.url, data=product)
            self.products.append(response.json()["id"])

        self.order_data = [
            {"id": self.products[0], "quantity": 1},
            {"id": self.products[1], "quantity": 1},
            {"id": self.products[2], "quantity": 1},
        ]

    def test_place_order_success(self):
        response = self.motun_client.post(
            self.place_order_url, data=self.order_data, format="json"
        )
        self.motun.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(self.motun.account_balance == 9700)
        self.assertTrue(Orders.objects.all().count() == 1)
    
    def test_place_order_different_quantities_success(self):
        self.order_data = [
            {"id": self.products[0], "quantity": 3},
            {"id": self.products[1], "quantity": 2},
            {"id": self.products[2], "quantity": 5},
        ]
        response = self.motun_client.post(
            self.place_order_url, data=self.order_data, format="json"
        )
        self.motun.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(self.motun.account_balance == 9000)

    def test_place_order_not_enough_balance(self):
        self.kunle_client.force_authenticate(user=self.kunle)
        response = self.kunle_client.post(
            self.place_order_url, data=self.order_data, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_place_order_business_owner(self):
        response = self.kolade_client.post(
            self.place_order_url, data=self.order_data, format="json"
        )
        self.kunle.refresh_from_db()
        self.assertEqual(response.status_code, status.HTTP_406_NOT_ACCEPTABLE)

    @unittest.mock.patch("shopapp.views.generate_order_id")
    def test_same_order_id(self, mock_generate):
        self.motun.save(update_fields=["account_balance"])
        mock_generate.return_value = "DUPLICATE123"
        Orders.objects.create(order_id="DUPLICATE123", user=self.motun)

        response = self.motun_client.post(
            self.place_order_url, data=self.order_data, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_place_order_fail_invalid_quantity(self):
        self.order_data = [
            {"id": self.products[0], "quantity": 10},
            {"id": self.products[1], "quantity": 1},
            {"id": self.products[2], "quantity": 1},
        ]
        response = self.motun_client.post(
            self.place_order_url, self.order_data, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.motun.refresh_from_db()
        self.assertTrue(self.motun.account_balance == 10000)
        self.assertTrue(Orders.objects.all().count() == 0)


class FailedOrderTest(PlaceOrderTest):
    "Refused checkouts are recorded in FailedOrder; real orders and bad requests are not"

    def post_order(self, client, query=""):
        return client.post(self.place_order_url + query, data=self.order_data, format="json")

    def test_success_records_nothing(self):
        response = self.post_order(self.motun_client)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(FailedOrder.objects.count(), 0)

    def test_not_enough_balance_recorded(self):
        self.kunle_client.force_authenticate(user=self.kunle)
        response = self.post_order(self.kunle_client)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        failed = FailedOrder.objects.get()
        self.assertEqual(failed.user, self.kunle)
        self.assertEqual(failed.reason, FailedOrder.INSUFFICIENT_BALANCE)
        self.assertEqual(failed.detail, "Not enough balance")
        self.assertEqual(failed.amount, Decimal("300.00"))
        self.assertEqual(failed.balance, Decimal("0.00"))
        self.assertEqual(len(failed.items), 3)
        self.assertEqual(failed.items[0]["quantity"], 1)
        self.assertEqual(Orders.objects.count(), 0)

    def test_out_of_stock_recorded(self):
        self.order_data[0]["quantity"] = 10
        response = self.post_order(self.motun_client)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        failed = FailedOrder.objects.get()
        self.assertEqual(failed.reason, FailedOrder.OUT_OF_STOCK)
        self.assertIn("in stock", failed.detail)
        # the rolled-back order and balance change are gone; only the failure record stays
        self.motun.refresh_from_db()
        self.assertEqual(self.motun.account_balance, 10000)
        self.assertEqual(failed.balance, Decimal("10000.00"))
        self.assertEqual(Orders.objects.count(), 0)

    def test_invalid_discount_recorded(self):
        response = self.post_order(self.motun_client, query="?discount=fake123")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

        failed = FailedOrder.objects.get()
        self.assertEqual(failed.reason, FailedOrder.INVALID_DISCOUNT)
        self.assertEqual(failed.discount_code, "FAKE123")
        self.assertIsNone(failed.amount)  # failed before the total was worked out

    @unittest.mock.patch("shopapp.views.generate_order_id")
    def test_order_id_collision_recorded(self, mock_generate):
        mock_generate.return_value = "DUPLICATE123"
        Orders.objects.create(order_id="DUPLICATE123", user=self.motun)
        response = self.post_order(self.motun_client)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(FailedOrder.objects.get().reason, FailedOrder.ORDER_ID_COLLISION)

    def test_malformed_request_not_recorded(self):
        self.order_data = [{"id": 999999, "quantity": 1}]
        response = self.post_order(self.motun_client)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(FailedOrder.objects.count(), 0)

    def test_recording_error_does_not_change_response(self):
        self.kunle_client.force_authenticate(user=self.kunle)
        with unittest.mock.patch.object(FailedOrder.objects, "create", side_effect=RuntimeError("db down")):
            response = self.post_order(self.kunle_client)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.json()["detail"], "Not enough balance")

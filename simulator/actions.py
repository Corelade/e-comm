"""
What simulated people do. Buyer actions are picked at random by weight; seller jobs run on a timer.
A 4xx answer (out of stock, not enough balance, bad code) is normal shop life and is counted as
"rejected"; 5xx and dropped connections are the failures worth looking at in Sentry.
"""

from urllib.parse import quote

from .client import ApiError

SEARCH_TERMS = [
    "juice", "smoothie", "latte", "tea", "zobo", "water", "shake", "lemonade", "coffee",
    "kunu", "mango", "ginger", "chocolate", "kombucha", "cola", "milk", "berry",
]
SORTS = ["featured", "price-asc", "price-desc", "name"]
REVIEW_COMMENTS = {
    5: ["Absolutely delicious!", "Best I've had in a while.", "Fresh and perfectly sweet.", ""],
    4: ["Really good, slightly pricey.", "Tasty, would buy again.", ""],
    3: ["It was okay.", "Decent, nothing special.", ""],
    2: ["Not as fresh as I hoped."],
    1: ["Disappointed, would not buy again."],
}


class Shop:
    "Shared state for the actions: the API, the accounts, stats, settings"

    def __init__(self, api, accounts, stats, config):
        self.api, self.accounts, self.stats, self.config = api, accounts, stats, config
        self.product_count = 0  # last seen size of the marketplace, to pick random pages


def rejected(shop, e):
    shop.stats.event(f"rejected: {e.endpoint} {e.status} {e.detail}"[:110])


def list_products(shop, rng, query):
    data = shop.api.request("GET", "/products/", "GET /products/", query=query)
    if not query.get("q") and not query.get("store"):
        shop.product_count = data.get("count", shop.product_count)
    return data.get("results", [])


def random_page(shop, rng, page_size):
    pages = max(1, -(-shop.product_count // page_size))
    return rng.randint(1, pages)


# ---------------------------------------------------------------- buyers

def browse(shop, rng, buyer):
    "Home page, a product listing (maybe searched or sorted), then a few product pages"
    shop.accounts.call(buyer, "GET", "/", "GET /")
    page_size = rng.choice([12, 24, 48])
    query = {"page_size": page_size, "sort": rng.choice(SORTS)}
    roll = rng.random()
    if roll < 0.3:
        query["q"] = rng.choice(SEARCH_TERMS)
    else:
        query["page"] = random_page(shop, rng, page_size)
    products = list_products(shop, rng, query)

    for product in rng.sample(products, k=min(len(products), rng.randint(1, 3))):
        shop.accounts.call(buyer, "GET", f"/products/{product['id']}/", "GET /products/<id>/")
        if rng.random() < 0.4:
            shop.api.request("GET", f"/products/{product['id']}/reviews", "GET /products/<id>/reviews")
        if rng.random() < 0.2 and product.get("business"):
            # "more from this store"
            list_products(shop, rng, {"store": product["business"], "exclude": product["id"], "page_size": 8})


def deposit(shop, rng, buyer, amount=None):
    if amount is None:
        # mostly small top-ups, now and then a big one
        amount = rng.choice([rng.uniform(10, 300)] * 6 + [rng.uniform(300, 3000)] * 3 + [rng.uniform(3000, 20000)])
    data = shop.accounts.call(
        buyer, "POST", "/account/top-up", "POST /account/top-up", body={"amount": round(amount, 2)}
    )
    buyer.balance = float(data.get("account_balance", buyer.balance + amount))
    shop.stats.event("deposit")
    shop.stats.event("deposited", int(amount))


def place_order(shop, rng, buyer):
    "Pick 1-3 in-stock products, maybe top up or use a discount code, then check out"
    page_size = 48
    products = list_products(
        shop, rng, {"page_size": page_size, "sort": rng.choice(SORTS), "page": random_page(shop, rng, page_size)}
    )
    products = [p for p in products if p.get("quantity", 0) > 0]
    if not products:
        return

    basket = []
    for product in rng.sample(products, k=min(len(products), rng.choices([1, 2, 3], weights=[60, 28, 12])[0])):
        qty = rng.choices([1, 2, 3, 4, 6], weights=[45, 30, 12, 8, 5])[0]
        basket.append((product, min(qty, product["quantity"])))
    cost = sum(float(p["price"]) * q for p, q in basket)

    # the cart re-checks price and stock before checkout
    ids = ",".join(str(p["id"]) for p, _ in basket)
    shop.api.request("GET", "/products/", "GET /products/?ids=", query={"ids": ids})

    # most people top up when short; the rest try anyway and get turned down
    if buyer.balance < cost and rng.random() < 0.7:
        deposit(shop, rng, buyer, amount=cost * rng.uniform(1.0, 3.0) + rng.uniform(0, 50))

    query = None
    roll = rng.random()
    if roll < 0.15:
        code = shop.accounts.random_code(rng)
        if code:
            shop.accounts.call(buyer, "GET", "/discounts/check", "GET /discounts/check", query={"code": code})
            query = {"discount": code}
    elif roll < 0.17:
        query = {"discount": f"FAKE{rng.randint(100, 999)}"}  # mistyped code

    try:
        data = shop.accounts.call(
            buyer, "POST", "/products/place-order", "POST /products/place-order",
            body=[{"id": p["id"], "quantity": q} for p, q in basket], query=query,
        )
    except ApiError as e:
        if 400 <= e.status < 500:
            shop.stats.event("order rejected")
            rejected(shop, e)
            return
        raise
    amount = float((data.get("order_data") or {}).get("amount") or cost)
    buyer.balance -= amount
    shop.stats.event("order placed")
    shop.stats.event("order value", int(amount))


def view_orders(shop, rng, buyer):
    orders = shop.accounts.call(buyer, "GET", "/orders/", "GET /orders/")
    orders = orders.get("results", []) if isinstance(orders, dict) else orders or []
    if orders and rng.random() < 0.5:
        order = rng.choice(orders[:10])
        shop.accounts.call(buyer, "GET", f"/orders/{order['order_id']}", "GET /orders/<order_id>")
    return orders


def review(shop, rng, buyer):
    "Rate something this buyer has bought"
    orders = view_orders(shop, rng, buyer)
    items = [item for order in orders[:20] for item in order.get("items", [])]
    if not items:
        return
    item = rng.choice(items)
    rating = rng.choices([5, 4, 3, 2, 1], weights=[45, 30, 13, 7, 5])[0]
    try:
        shop.accounts.call(
            buyer, "POST", f"/products/{item['product_id']}/reviews", "POST /products/<id>/reviews",
            body={"rating": rating, "comment": rng.choice(REVIEW_COMMENTS[rating])},
        )
    except ApiError as e:
        if 400 <= e.status < 500:
            rejected(shop, e)
            return
        raise
    shop.stats.event("review")


def wishlist(shop, rng, buyer):
    shop.accounts.call(buyer, "GET", "/wishlist/", "GET /wishlist/")


BUYER_ACTIONS = [
    (browse, 45),
    (place_order, 25),
    (deposit, 10),
    (view_orders, 10),
    (review, 5),
    (wishlist, 5),
]


# ---------------------------------------------------------------- sellers

def store_path(seller):
    return f"/admin_store/{quote(seller.store, safe='')}"


def restock(shop, rng, seller):
    "Open the dashboard, refill anything running low by a random amount, note discount codes"
    config = shop.config
    store = shop.accounts.call(seller, "GET", store_path(seller), "GET /admin_store/<store>")
    low = [
        p for p in store.get("products", [])
        if not p.get("deleted") and p.get("quantity", 0) < config.low_stock
    ]
    for product in low:
        added = rng.randint(config.restock_min, config.restock_max)
        shop.accounts.call(
            seller, "PATCH", f"{store_path(seller)}/{product['id']}", "PATCH /admin_store/<store>/<id>",
            body={"quantity": product["quantity"] + added},
        )
        shop.stats.event("restock")
        shop.stats.event("restocked units", added)

    discounts = shop.accounts.call(seller, "GET", f"{store_path(seller)}/discounts", "GET /admin_store/<store>/discounts")
    discounts = discounts.get("results", []) if isinstance(discounts, dict) else discounts or []
    shop.accounts.add_codes(d["code"] for d in discounts if d.get("active"))


def fulfil(shop, rng, seller):
    "Ship some Processing orders and deliver some Shipped ones"
    for current, new, chance, event in [("Shipped", "Delivered", 0.5, "delivered"), ("Processing", "Shipped", 0.7, "shipped")]:
        data = shop.accounts.call(
            seller, "GET", f"{store_path(seller)}/orders", "GET /admin_store/<store>/orders",
            query={"status": current, "page_size": 20},
        )
        for order in data.get("results", []):
            if rng.random() > chance:
                continue
            shop.accounts.call(
                seller, "PATCH", f"{store_path(seller)}/orders/{quote(order['order_id'], safe='')}",
                "PATCH /admin_store/<store>/orders/<id>", body={"status": new},
            )
            shop.stats.event(event)

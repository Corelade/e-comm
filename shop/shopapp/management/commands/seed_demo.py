import random
from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Q
from django.utils.timezone import now

from shopapp.models import (
    User, Business, ProductItem, ProductItemMods, Orders, OrderItems, StoreOrder, Discount,
    ForgotPasswordToken, Review, Refunds,
)
from shopapp.ratings import deferred_ratings
from shopapp.utils import generate_order_id


DEMO_DOMAIN = "demo.shop"
DEMO_PASSWORD = "Demo@1234"

FIRST_NAMES = [
    "ada", "bola", "chioma", "david", "emeka", "funmi", "grace", "hassan", "ifeoma", "james",
    "kemi", "lola", "musa", "ngozi", "olu", "peter", "quadri", "rita", "segun", "tunde",
    "uche", "victor", "wale", "xavier", "yemi", "zainab", "amaka", "bayo", "dayo", "efe",
    "femi", "gbenga", "halima", "ibrahim", "jide", "kunle", "lara", "mary", "nkechi", "obi",
    "sade", "tobi", "usman", "vivian", "yusuf", "aisha", "chidi", "fatima", "kola", "sarah",
]
LAST_NAMES = [
    "adeyemi", "okafor", "bello", "eze", "ogunleye", "nwosu", "abubakar", "balogun", "okoro", "afolabi",
    "ibrahim", "chukwu", "danjuma", "adebayo", "obi", "lawal", "uzor", "salami", "oyelaran", "smith",
    "johnson", "mensah", "owusu", "kamara", "diallo", "okeke", "ajayi", "oni", "yusuf", "akande",
]
STORE_STYLES = [
    "drinks", "juice bar", "brews", "beverages", "refreshments", "smoothies", "tea house",
    "coffee co", "sips", "drink hub", "pantry", "cellar", "cold room", "fizz", "press",
]
# name -> typical price; each store stocks a random subset at its own price
CATALOGUE = {
    "cold brew": 6, "iced latte": 5, "espresso shot": 3, "cappuccino": 4, "mocha": 5,
    "lemonade": 4, "pink lemonade": 4, "orange juice": 4, "pineapple juice": 4, "apple juice": 4,
    "watermelon juice": 5, "carrot juice": 5, "green detox juice": 7, "mango smoothie": 7,
    "berry smoothie": 7, "banana smoothie": 6, "avocado smoothie": 8, "protein shake": 9,
    "hibiscus zobo": 3, "kunu": 3, "tiger nut milk": 5, "chapman": 5, "palm wine": 6,
    "ginger shot": 5, "turmeric shot": 5, "iced tea": 3, "peach iced tea": 3, "green tea": 3,
    "chai latte": 5, "matcha latte": 6, "hot chocolate": 4, "coconut water": 4, "sparkling water": 2,
    "still water": 1, "cola": 2, "ginger ale": 3, "tonic water": 3, "kombucha": 6,
    "energy drink": 4, "malt drink": 3, "yoghurt drink": 3, "milkshake": 6, "bubble tea": 6,
    "cucumber cooler": 5, "mint mojito (alcohol free)": 6, "sobolo": 3, "fura da nono": 4,
}
# short description = opener + detail + serving note
DESCRIPTION_OPENERS = [
    "Our {name} is made fresh every morning",
    "A customer favourite, our {name} is prepared in small batches",
    "Made the way we like it at home, this {name} is",
    "Our {name} is",
]
DESCRIPTION_DETAILS = [
    "with no added preservatives",
    "using locally sourced ingredients",
    "with just the right amount of sweetness",
    "and bottled the same day",
]
DESCRIPTION_NOTES = [
    "Best served chilled.",
    "Keep refrigerated and enjoy within three days.",
    "Great on its own or with a meal.",
    "Shake well before drinking.",
]
REVIEW_COMMENTS = {
    5: ["Absolutely delicious, will order again!", "Best I've had in a long time.", "Fresh and perfectly sweet.", "Arrived quickly and tasted amazing.", ""],
    4: ["Really good, slightly pricey.", "Tasty and fresh. Would buy again.", "Nice flavour, delivery was a bit slow.", ""],
    3: ["It was okay, nothing special.", "Decent, but I've had better.", "A bit too sweet for me.", ""],
    2: ["Not as fresh as I hoped.", "Arrived warm, flavour was off."],
    1: ["Disappointed, would not buy again.", "Tasted flat and arrived late."],
}


def is_demo(field="email"):
    return {f"{field}__endswith": f"@{DEMO_DOMAIN}"}


class Command(BaseCommand):
    help = (
        f"Fill the database with random demo buyers, stores, products and orders. "
        f"Demo accounts use @{DEMO_DOMAIN} emails; --clear removes only those."
    )

    def add_arguments(self, parser):
        parser.add_argument("--buyers", type=int, default=1000)
        parser.add_argument("--sellers", type=int, default=200)
        parser.add_argument("--orders", type=int, default=8000)
        parser.add_argument("--days", type=int, default=180, help="how far back order history goes")
        parser.add_argument("--seed", type=int, default=None, help="random seed for repeatable data")
        parser.add_argument("--clear", action="store_true", help="only remove existing demo data")
        parser.add_argument(
            "--append", action="store_true",
            help="keep existing demo data and add to it; new orders mix old and new buyers and stores",
        )

    def handle(self, *args, **options):
        random.seed(options["seed"])
        append = options["append"] and not options["clear"]

        # bulk_create skips the signals that keep product ratings current; recalculate once at the end
        with transaction.atomic(), deferred_ratings():
            if not append:
                removed = self.clear()
                if removed:
                    self.stdout.write(f"Removed previous demo data ({removed} users).")
                if options["clear"]:
                    return

            # existing demo data that new orders can also use (empty unless appending)
            old_buyers = list(User.objects.filter(username__startswith="buyer", **is_demo()))
            old_stores = list(Business.objects.filter(**is_demo("owner__email")))
            old_products = list(ProductItem.objects.filter(business__in=old_stores).select_related("business"))
            old_discounts = list(Discount.objects.filter(business__in=old_stores))

            password = make_password(DEMO_PASSWORD)  # hash once; hashing per user would take minutes
            sellers = self.create_users("seller", options["sellers"], password)
            buyers = self.create_users("buyer", options["buyers"], password)
            stores = self.create_stores(sellers)
            products = self.create_products(stores)
            discounts = self.create_discounts(stores)
            orders, item_count = self.create_orders(
                old_buyers + buyers, old_stores + stores, old_products + products,
                old_discounts + discounts, options["orders"], options["days"],
            )
            review_count = self.create_reviews(orders)

        self.stdout.write(self.style.SUCCESS(
            f"Created {len(sellers)} sellers, {len(buyers)} buyers, {len(stores)} stores, {len(products)} products, "
            f"{len(discounts)} discount codes, {len(orders)} orders ({item_count} items), {review_count} reviews."
        ))
        if append:
            self.stdout.write(f"Kept {len(old_buyers)} existing demo buyers and {len(old_stores)} existing stores.")
        if sellers and buyers:
            self.stdout.write(
                f"Log in as any demo account with password {DEMO_PASSWORD}, e.g. "
                f"{sellers[0].email} (owns '{stores[0].business_name}') or {buyers[0].email}."
            )

    def clear(self):
        "Delete demo users and everything hanging off them; real users' data is untouched"
        users = User.objects.filter(**is_demo())
        count = users.count()
        if not count:
            return 0
        demo_products = ProductItem.objects.filter(business__owner__in=users)
        # these foreign keys are DO_NOTHING, so remove the rows that point at demo data first
        Refunds.objects.filter(Q(user__in=users) | Q(business__owner__in=users)).delete()
        OrderItems.objects.filter(order__user__in=users).delete()
        OrderItems.objects.filter(product__in=demo_products).delete()
        StoreOrder.objects.filter(Q(order__user__in=users) | Q(business__owner__in=users)).delete()
        ProductItemMods.objects.filter(product__in=demo_products).delete()
        Orders.objects.filter(user__in=users).delete()
        ForgotPasswordToken.objects.filter(user__in=users).delete()
        users.delete()  # cascades to stores, products, discounts and tokens
        return count

    def next_number(self, role):
        "1 more than the highest existing demo number for this role, e.g. 1001 if buyer1000 exists"
        names = User.objects.filter(username__startswith=role, **is_demo()).values_list("username", flat=True)
        numbers = [int(n[len(role):]) for n in names if n[len(role):].isdigit()]
        return max(numbers, default=0) + 1

    def create_users(self, role, count, password):
        start = self.next_number(role)
        users = []
        for i in range(start, start + count):
            first, last = random.choice(FIRST_NAMES), random.choice(LAST_NAMES)
            users.append(User(
                username=f"{role}{i}",
                email=f"{role}{i}@{DEMO_DOMAIN}",
                first_name=first,
                last_name=last,
                password=password,
                account_balance=round(random.uniform(50, 5000), 2) if role == "buyer" else 0,
            ))
        User.objects.bulk_create(users, batch_size=500)
        return list(User.objects.filter(username__in=[u.username for u in users]).order_by("id"))

    def create_stores(self, sellers):
        used = set(Business.objects.values_list("business_name", flat=True))
        stores = []
        for seller in sellers:
            name = f"{seller.first_name} {random.choice(STORE_STYLES)}"
            n = 2
            while name in used:
                name = f"{seller.first_name} {random.choice(STORE_STYLES)} {n}"
                n += 1
            used.add(name)
            stores.append(Business(owner=seller, business_name=name))
        Business.objects.bulk_create(stores, batch_size=500)
        return list(Business.objects.filter(owner__in=sellers).order_by("id"))

    def create_products(self, stores):
        products = []
        for store in stores:
            for name in random.sample(list(CATALOGUE), random.randint(5, 14)):
                price = max(1, round(CATALOGUE[name] * random.uniform(0.8, 1.4)))
                # most items stocked, some running low, a few sold out
                quantity = random.choices(
                    [random.randint(20, 150), random.randint(1, 5), 0], weights=[80, 14, 6]
                )[0]
                description = (
                    f"{random.choice(DESCRIPTION_OPENERS).format(name=name)} {random.choice(DESCRIPTION_DETAILS)}. "
                    f"{random.choice(DESCRIPTION_NOTES)}"
                )
                products.append(ProductItem(
                    business=store, name=name, price=price, quantity=quantity, description=description,
                ))
        ProductItem.objects.bulk_create(products, batch_size=1000)
        return list(ProductItem.objects.filter(business__in=stores).select_related("business"))

    def create_discounts(self, stores):
        discounts = []
        for store in random.sample(stores, k=len(stores) // 2):
            for _ in range(random.randint(1, 3)):
                discounts.append(Discount(
                    business=store,
                    code=f"{random.choice(['SAVE', 'DEAL', 'PROMO', 'SIP', 'FRESH'])}{store.id}{random.randint(10, 99)}",
                    percent=random.choice([5, 10, 10, 15, 20, 25]),
                    active=random.random() < 0.75,
                ))
        # codes are unique; drop the rare collision instead of failing the whole seed
        unique = {d.code: d for d in discounts}
        Discount.objects.bulk_create(unique.values(), batch_size=500)
        return list(Discount.objects.filter(business__in=stores))

    def create_orders(self, buyers, stores, products, discounts, count, days):
        by_store = {}
        for p in products:
            by_store.setdefault(p.business_id, []).append(p)
        codes_by_store = {}
        for d in discounts:
            codes_by_store.setdefault(d.business_id, []).append(d)

        # a few stores and loyal customers account for most sales, like a real marketplace
        store_weights = [random.paretovariate(1.2) for _ in stores]
        buyer_weights = [random.paretovariate(1.5) for _ in buyers]
        taken = set(Orders.objects.values_list("order_id", flat=True))
        current = now()

        orders, order_items, placed_at = [], [], {}
        for _ in range(count):
            buyer = random.choices(buyers, weights=buyer_weights)[0]
            order_stores = random.choices(stores, weights=store_weights, k=random.choices([1, 2], weights=[85, 15])[0])
            # orders get more frequent towards today, so revenue charts trend upwards
            placed = current - timedelta(
                days=int(days * random.random() ** 1.6), hours=random.randint(0, 23), minutes=random.randint(0, 59)
            )
            age = (current - placed).days
            status = "Delivered" if age > 7 else random.choice(["Processing", "Shipped", "Delivered"]) if age > 2 else random.choice(["Processing", "Processing", "Shipped"])

            discount = None
            if random.random() < 0.15 and codes_by_store.get(order_stores[0].id):
                discount = random.choice(codes_by_store[order_stores[0].id])

            order_id = generate_order_id()
            while order_id in taken:
                order_id = generate_order_id()
            taken.add(order_id)
            placed_at[order_id] = placed

            order = Orders(
                order_id=order_id, user=buyer, status=status, time_placed=placed,
                discount_code=discount.code if discount else "",
            )
            total = 0
            for store in set(order_stores):
                for product in random.sample(by_store[store.id], k=min(len(by_store[store.id]), random.randint(1, 3))):
                    price = product.price
                    if discount and discount.business_id == store.id:
                        price = round(price * (100 - discount.percent) / 100, 2)
                    quantity = random.choices([1, 2, 3, 4, 6], weights=[45, 30, 12, 8, 5])[0]
                    total += price * quantity
                    order_items.append((order, OrderItems(product=product, quantity=quantity, price=price)))
            order.amount = round(total, 2)
            orders.append(order)

        Orders.objects.bulk_create(orders, batch_size=1000)
        # MySQL doesn't return ids from bulk_create, so look them up by order_id
        ids = dict(Orders.objects.filter(order_id__in=placed_at).values_list("order_id", "id"))
        for order in orders:
            order.pk = ids[order.order_id]
            # auto_now_add overwrote time_placed on insert; put the generated history back
            order.time_placed = placed_at[order.order_id]
        Orders.objects.bulk_update(orders, ["time_placed"], batch_size=1000)

        # each store's part of an order; the whole order shares one status, so they all start with it
        amounts = {}
        for order, item in order_items:
            key = (order.pk, item.product.business_id)
            amounts[key] = amounts.get(key, 0) + item.quantity * item.price
        status_of = {order.pk: order.status for order in orders}
        StoreOrder.objects.bulk_create([
            StoreOrder(order_id=order_pk, business_id=business_id, status=status_of[order_pk], amount=round(amount, 2))
            for (order_pk, business_id), amount in amounts.items()
        ], batch_size=2000)
        store_order_ids = {
            (order_pk, business_id): pk
            for pk, order_pk, business_id in StoreOrder.objects.filter(order__in=orders)
            .values_list("pk", "order_id", "business_id")
        }

        for order, item in order_items:
            item.order = order
            item.store_order_id = store_order_ids[(order.pk, item.product.business_id)]
        OrderItems.objects.bulk_create([item for _, item in order_items], batch_size=2000)
        return orders, len(order_items)

    def create_reviews(self, orders):
        "About one in eight purchases gets reviewed, mostly favourably; one review per buyer per product"
        bought = list(
            OrderItems.objects.filter(order__in=orders)
            .values_list("order__user_id", "product_id", "order__time_placed")
            .order_by("order__time_placed")
        )
        # when appending, some buyers already reviewed a product; the database allows one each
        already = set(
            Review.objects.filter(product_id__in={p for _, p, _ in bought})
            .values_list("user_id", "product_id")
        )
        reviews = {}
        for user_id, product_id, placed in bought:
            if (user_id, product_id) in reviews or (user_id, product_id) in already or random.random() > 0.12:
                continue
            rating = random.choices([5, 4, 3, 2, 1], weights=[45, 30, 13, 7, 5])[0]
            reviews[(user_id, product_id)] = (
                Review(user_id=user_id, product_id=product_id, rating=rating,
                       comment=random.choice(REVIEW_COMMENTS[rating])),
                placed + timedelta(days=random.randint(1, 6)),
            )
        Review.objects.bulk_create([r for r, _ in reviews.values()], batch_size=2000)

        # auto_now_add stamped them all "now"; date each review a few days after its purchase
        saved = [
            r for r in Review.objects.filter(product_id__in={p for _, p in reviews})
            if (r.user_id, r.product_id) in reviews
        ]
        for review in saved:
            review.date_created = min(reviews[(review.user_id, review.product_id)][1], now())
        Review.objects.bulk_update(saved, ["date_created"], batch_size=2000)
        return len(reviews)

import random
import threading

from .client import ApiError


class Account:
    def __init__(self, email, role):
        self.email, self.role = email, role
        self.token = None
        self.store = None  # seller's store name, from the login response
        self.balance = 0.0
        self.dead = False  # login failed: account doesn't exist (seeded fewer users?)
        self.lock = threading.Lock()


class Accounts:
    """
    The demo buyers and sellers. Each logs in on first use and keeps its token,
    so a long run doesn't hammer the login endpoint. A few loyal buyers get picked
    far more often than the rest, like real repeat customers.
    """

    def __init__(self, api, config, stats):
        self.api, self.config, self.stats = api, config, stats
        self.buyers = [Account(f"buyer{i}@{config.domain}", "buyer") for i in range(1, config.buyers + 1)]
        self.sellers = [Account(f"seller{i}@{config.domain}", "seller") for i in range(1, config.sellers + 1)]
        weights_rng = random.Random(config.seed)
        self.buyer_weights = [weights_rng.paretovariate(1.5) for _ in self.buyers]
        self.discount_codes = set()  # active codes sellers have shown us; buyers sometimes use one
        self.lock = threading.Lock()

    def pick_buyer(self, rng):
        return self._pick(rng, self.buyers, self.buyer_weights)

    def pick_seller(self, rng):
        return self._pick(rng, self.sellers, None)

    def _pick(self, rng, accounts, weights):
        for _ in range(20):
            account = rng.choices(accounts, weights=weights)[0]
            if not account.dead and self.login(account):
                return account
        if all(a.dead for a in accounts):
            raise SystemExit(
                f"No demo {accounts[0].role} can log in. Run `python manage.py seed_demo` first, "
                f"or check --password / --domain."
            )
        return None

    def login(self, account):
        with account.lock:
            if account.token:
                return True
            if account.dead:
                return False
            try:
                data = self.api.request(
                    "POST", "/auth/login/", "POST /auth/login/",
                    body={"email": account.email, "password": self.config.password},
                )
            except ApiError as e:
                if e.status == 401:
                    account.dead = True
                    self.stats.event(f"rejected: login failed for {account.role}")
                return False
            account.token = data["token"]
            user = data.get("user") or {}
            account.store = user.get("business")
            account.balance = float(user.get("account_balance") or 0)
            return True

    def call(self, account, method, path, endpoint, **kwargs):
        "Request as `account`; on 401 (token gone) log in again and retry once"
        try:
            return self.api.request(method, path, endpoint, token=account.token, **kwargs)
        except ApiError as e:
            if e.status != 401:
                raise
            with account.lock:
                account.token = None
            if not self.login(account):
                raise
            return self.api.request(method, path, endpoint, token=account.token, **kwargs)

    def add_codes(self, codes):
        with self.lock:
            self.discount_codes.update(codes)

    def random_code(self, rng):
        with self.lock:
            return rng.choice(sorted(self.discount_codes)) if self.discount_codes else None

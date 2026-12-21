"""
Simulate a live shop against the drinkshop API: shoppers browse, top up and place orders,
while sellers restock and ship on a timer.

    python -m simulator                         # 10 shoppers until Ctrl-C, against 127.0.0.1:8000
    python -m simulator --users 50 --duration 30m
    python -m simulator --url http://localhost:8000 --seed 1 --duration 2m
"""

import argparse
import random
import re
import sys
import threading
import time
import traceback
from datetime import datetime

from . import actions
from .accounts import Accounts
from .client import Api, ApiError
from .config import Config
from .stats import Stats

# how busy the shop is at each hour of the day, relative to normal
HOURLY_TRAFFIC = [
    0.3, 0.2, 0.15, 0.15, 0.2, 0.3, 0.5, 0.8, 1.0, 1.0, 1.1, 1.2,  # 00-11
    1.4, 1.4, 1.1, 1.0, 1.0, 1.2, 1.5, 1.6, 1.5, 1.2, 0.8, 0.5,  # 12-23
]


def parse_duration(text):
    match = re.fullmatch(r"(\d+(?:\.\d+)?)([smh]?)", text.strip())
    if not match:
        raise argparse.ArgumentTypeError("use e.g. 90s, 10m, 2h or 0 for no limit")
    return float(match[1]) * {"": 1, "s": 1, "m": 60, "h": 3600}[match[2]]


def parse_args():
    d = Config()
    p = argparse.ArgumentParser(prog="python -m simulator", description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--url", default=d.base_url, help="API base URL (default %(default)s)")
    p.add_argument("--users", type=int, default=d.users, help="simultaneous shoppers (default %(default)s)")
    p.add_argument("--think", type=float, default=d.think, help="average seconds between a shopper's actions (default %(default)s)")
    p.add_argument("--duration", type=parse_duration, default=d.duration, help="how long to run: 90s, 10m, 2h; 0 = until Ctrl-C")
    p.add_argument("--no-peak-hours", action="store_true", help="same traffic all day instead of busier lunch and evening")
    p.add_argument("--buyers", type=int, default=d.buyers, help="demo buyers that exist (default %(default)s)")
    p.add_argument("--sellers", type=int, default=d.sellers, help="demo sellers that exist (default %(default)s)")
    p.add_argument("--password", default=d.password, help="demo account password")
    p.add_argument("--restock-every", type=parse_duration, default=d.restock_every, help="time between restock rounds (default 60s)")
    p.add_argument("--restock-sellers", type=int, default=d.restock_sellers, help="stores checked per restock round (default %(default)s)")
    p.add_argument("--low-stock", type=int, default=d.low_stock, help="restock products below this quantity (default %(default)s)")
    p.add_argument("--restock-min", type=int, default=d.restock_min, help="smallest restock amount (default %(default)s)")
    p.add_argument("--restock-max", type=int, default=d.restock_max, help="largest restock amount (default %(default)s)")
    p.add_argument("--fulfil-every", type=parse_duration, default=d.fulfil_every, help="time between ship/deliver rounds (default 30s)")
    p.add_argument("--fulfil-sellers", type=int, default=d.fulfil_sellers, help="stores processed per ship/deliver round (default %(default)s)")
    p.add_argument("--report-every", type=parse_duration, default=d.report_every, help="time between progress reports (default 30s)")
    p.add_argument("--seed", type=int, default=None, help="random seed for a repeatable run")
    p.add_argument("--wait", type=parse_duration, default=0, help="keep retrying this long if the API isn't up yet, e.g. 2m (default: fail at once)")
    a = p.parse_args()
    if not 1 <= a.restock_min <= a.restock_max:
        p.error("--restock-min must be at least 1 and not above --restock-max")
    return Config(
        base_url=a.url.rstrip("/"), users=a.users, think=a.think, duration=a.duration,
        peak_hours=not a.no_peak_hours, buyers=a.buyers, sellers=a.sellers, password=a.password,
        restock_every=a.restock_every, restock_sellers=a.restock_sellers, low_stock=a.low_stock,
        restock_min=a.restock_min, restock_max=a.restock_max, fulfil_every=a.fulfil_every,
        fulfil_sellers=a.fulfil_sellers, report_every=a.report_every, seed=a.seed, wait=a.wait,
    )


def run_safely(shop, func, *args):
    "Run one action; a failed request is already counted, so only note why and carry on"
    try:
        func(shop, *args)
    except ApiError as e:
        if 400 <= e.status < 500:
            actions.rejected(shop, e)
        else:
            shop.stats.event(f"error: {e.endpoint} {e.status} {e.detail}"[:110])
    except SystemExit:
        raise
    except Exception as e:  # a bug in the simulator itself: report it, don't stop the run
        shop.stats.event(f"error: simulator {type(e).__name__}: {e}"[:110])
        traceback.print_exc()


def shopper(shop, stop, index, fatal):
    config = shop.config
    rng = random.Random(None if config.seed is None else config.seed * 1000 + index)
    funcs, weights = zip(*actions.BUYER_ACTIONS)
    stop.wait(rng.uniform(0, config.think))  # don't all start at once
    while not stop.is_set():
        try:
            buyer = shop.accounts.pick_buyer(rng)
        except SystemExit as e:
            fatal.append(str(e))
            stop.set()
            return
        if buyer:
            run_safely(shop, rng.choices(funcs, weights=weights)[0], rng, buyer)
        level = HOURLY_TRAFFIC[datetime.now().hour] if config.peak_hours else 1.0
        stop.wait(rng.expovariate(level / config.think))


def seller_jobs(shop, stop, fatal):
    "Cron-like: restock and fulfil rounds on fixed intervals"
    config = shop.config
    rng = random.Random(None if config.seed is None else config.seed * 1000 - 1)
    jobs = [
        [actions.restock, config.restock_every, config.restock_sellers, 0.0],
        [actions.fulfil, config.fulfil_every, config.fulfil_sellers, 0.0],
    ]
    while not stop.is_set():
        now = time.monotonic()
        for job in jobs:
            func, every, count, due = job
            if now < due:
                continue
            job[3] = now + every
            for _ in range(count):
                if stop.is_set():
                    return
                try:
                    seller = shop.accounts.pick_seller(rng)
                except SystemExit as e:
                    fatal.append(str(e))
                    stop.set()
                    return
                if seller and seller.store:
                    run_safely(shop, func, rng, seller)
        stop.wait(max(0.5, min(j[3] for j in jobs) - time.monotonic()))


def reporter(shop, stop):
    while not stop.wait(shop.config.report_every):
        print(shop.stats.report(), flush=True)


def main():
    config = parse_args()
    stats = Stats()
    api = Api(config, stats)
    shop = actions.Shop(api, Accounts(api, config, stats), stats, config)

    give_up = time.monotonic() + config.wait
    while True:
        try:
            # a throwaway Stats so startup retries don't show up in the report
            Api(config, Stats()).request("GET", "/products/", "GET /products/", query={"page_size": 1})
            break
        except ApiError as e:
            if time.monotonic() >= give_up:
                sys.exit(f"Can't reach the API at {config.base_url} ({e.detail}). Is the server running?")
            print(f"Waiting for the API at {config.base_url} ({e.detail})...", flush=True)
            time.sleep(5)

    limit = f"for {config.duration:.0f}s" if config.duration else "until Ctrl-C"
    print(f"Simulating {config.users} shoppers against {config.base_url} {limit}. "
          f"Restocking {config.restock_sellers} stores every {config.restock_every:.0f}s.", flush=True)

    stop, fatal = threading.Event(), []
    threads = [threading.Thread(target=shopper, args=(shop, stop, i, fatal), daemon=True) for i in range(config.users)]
    threads.append(threading.Thread(target=seller_jobs, args=(shop, stop, fatal), daemon=True))
    threads.append(threading.Thread(target=reporter, args=(shop, stop), daemon=True))
    for t in threads:
        t.start()

    try:
        stop.wait(config.duration or None)
    except KeyboardInterrupt:
        print("\nStopping...", flush=True)
    stop.set()
    for t in threads:
        t.join(timeout=config.timeout + 1)

    print("\nFinal summary\n" + stats.report(detailed=True), flush=True)
    for role, accounts, flag in [("buyer", shop.accounts.buyers, "--buyers"), ("seller", shop.accounts.sellers, "--sellers")]:
        dead = sum(a.dead for a in accounts)
        if dead:
            live = sum(a.token is not None for a in accounts)
            print(f"Note: {dead} demo {role}s couldn't log in ({live} did). If you seeded fewer than "
                  f"{len(accounts)}, pass {flag} with the number you seeded.", flush=True)
    if fatal:
        sys.exit(fatal[0])


if __name__ == "__main__":
    main()

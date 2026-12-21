# Traffic simulator

Makes the shop behave like a live store by sending real HTTP requests to the API, so the traffic shows up in Sentry (performance and errors). It uses only the Python standard library and imports nothing from Django.

- **Shoppers** (`--users`) browse, search, top up their balance, place orders (sometimes with a discount code), check their orders and leave reviews.
- **Sellers** run like cron jobs. Every `--restock-every` they refill products below `--low-stock` by a random 1–10,000 units. Every `--fulfil-every` they move orders from Processing to Shipped to Delivered.

Needs the demo accounts from `python manage.py seed_demo` and a running server.

```bash
# from the drinkshop folder
python -m simulator                                  # 10 shoppers until Ctrl-C
python -m simulator --users 50 --duration 30m
python -m simulator --buyers 300 --sellers 50        # match what you seeded
python -m simulator --help                           # every option
```

A report prints every 30 seconds, with requests per second and p50/p95/max response time per endpoint. A final summary also lists why requests were turned down.

4xx answers such as "Not enough balance", out of stock or a bad discount code are normal shop behaviour and are counted as *rejected*. 5xx answers and dropped connections are the failures to look into in Sentry.

Watch your Sentry quota: with constant traffic, set `SENTRY_TRACES_SAMPLE_RATE` to about `0.05` in the server's `.env`.

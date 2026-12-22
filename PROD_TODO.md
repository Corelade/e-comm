# Prod TODO

Things that work locally but must be changed before deploying to production.
Tick each one off as it is done.

## Sentry
- [ ] Set `SENTRY_ENV=production` in the prod environment, so prod issues are kept apart from `dev` in Sentry (the default is `dev`).
- [ ] Set `SENTRY_TRACES_SAMPLE_RATE` low, or leave it unset (default `0.1`). Remove the local `1.0` so prod traffic doesn't use up the Sentry quota.
- [ ] Set `SENTRY_DSN` in the prod environment (not committed). Leave it unset anywhere Sentry should stay off.
- [ ] Make sure `/sentry-debug/` is not reachable: it is only added when `DEBUG` is on, so this is covered by turning `DEBUG` off (below). Optionally delete the route and `trigger_error` view once Sentry is confirmed in prod.
- [ ] Keep `send_default_pii` off (the default), so user emails and other personal details aren't sent to Sentry.
- [ ] Turn Sentry off for the order simulator, or give it its own `SENTRY_ENV`, so its constant traffic doesn't fill Sentry.
- [ ] Run the tests with Sentry off (`SENTRY_DSN= python manage.py test shopapp`), including in CI, so test errors aren't reported.

## Django settings
- [ ] `DEBUG=False` in the prod `.env`.
- [ ] Set `ALLOWED_HOSTS` to the real domain(s): it is `[]` in `shop/settings.py`, which only works while `DEBUG` is on. Suggested: `ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])`.
- [ ] Set `CORS_ALLOWED_ORIGINS` in the prod `.env` to the real frontend URL(s), e.g. `CORS_ALLOWED_ORIGINS=https://shop.example.com`. Unset, it defaults to `http://localhost:5173` (the local Vite dev server).
- [ ] Use a new, strong `SECRET_KEY` for prod, different from the local one.

## Server / Docker
- [ ] Don't use `python manage.py runserver` in prod (it is the command in `compose.yaml`). Use a production server such as gunicorn, and serve static files properly (e.g. `collectstatic` plus whitenoise or nginx).
- [ ] Run `python manage.py migrate` on deploy (e.g. migration `0024_user_account_balance_decimal`).

## Environment file
- [ ] Escape every `$` in `.env` values as `$$` (or single-quote the value). Docker Compose currently reads `$ph1` and `$xdhp` in a value as variables and blanks them.

## Database
- [ ] Plan cleanup for `FailedOrder`: the simulator adds a row for every refused checkout (~30% of its short-of-money baskets), so on a long-running prod/demo server it grows without limit. E.g. a periodic job that deletes rows older than 30 days, or keep simulator traffic off the prod DB.

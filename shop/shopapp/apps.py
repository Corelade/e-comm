from django.apps import AppConfig


class ShopappConfig(AppConfig):
    name = 'shopapp'

    def ready(self):
        from . import ratings  # noqa: F401  registers the signals that keep product ratings current

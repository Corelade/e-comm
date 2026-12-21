from dataclasses import dataclass
from typing import Optional


@dataclass
class Config:
    # where the Django API is running
    base_url: str = "http://127.0.0.1:8000"
    timeout: float = 15.0

    # demo accounts made by `python manage.py seed_demo`
    buyers: int = 100
    sellers: int = 10
    domain: str = "demo.shop"
    password: str = "Demo@1234"

    # buyer traffic: each simulated shopper does one action, then waits about `think` seconds
    users: int = 10
    think: float = 3.0
    peak_hours: bool = True  # busier at lunch and in the evening, quiet at night

    # seller jobs, run on a timer like cron
    restock_every: float = 60.0  # seconds between restock rounds
    restock_sellers: int = 5  # stores checked per round
    low_stock: int = 25  # products below this get restocked
    restock_min: int = 1
    restock_max: int = 10000
    fulfil_every: float = 30.0  # seconds between rounds of shipping and delivering orders
    fulfil_sellers: int = 5

    duration: float = 0.0  # seconds; 0 runs until Ctrl-C
    report_every: float = 30.0
    seed: Optional[int] = None
    wait: float = 0.0  # seconds to keep retrying at startup if the API isn't up yet

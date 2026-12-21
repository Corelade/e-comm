import threading
import time
from collections import Counter, defaultdict, deque


def percentile(values, pct):
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, int(round(pct / 100 * (len(ordered) - 1))))
    return ordered[index]


def ms(seconds):
    return f"{seconds * 1000:.0f}ms"


class Stats:
    "Thread-safe counters: per-endpoint latency and status codes, plus shop events (orders, restocks...)"

    def __init__(self):
        self.lock = threading.Lock()
        self.started = time.monotonic()
        self.latency = defaultdict(lambda: deque(maxlen=5000))  # recent samples per endpoint
        self.statuses = defaultdict(Counter)  # endpoint -> {status: count}; 0 means no response
        self.events = Counter()

    def record(self, endpoint, status, seconds):
        with self.lock:
            self.statuses[endpoint][status] += 1
            if status:
                self.latency[endpoint].append(seconds)

    def event(self, name, n=1):
        with self.lock:
            self.events[name] += n

    def report(self, detailed=False):
        with self.lock:
            elapsed = time.monotonic() - self.started
            statuses = {k: Counter(v) for k, v in self.statuses.items()}
            latency = {k: list(v) for k, v in self.latency.items()}
            events = Counter(self.events)

        total = sum(sum(c.values()) for c in statuses.values())
        failed = sum(c[s] for c in statuses.values() for s in c if s == 0 or s >= 500)
        h, rem = divmod(int(elapsed), 3600)
        lines = [
            f"[{h:02d}:{rem // 60:02d}:{rem % 60:02d}] {total:,} requests "
            f"({total / max(elapsed, 1):.1f}/s), {failed} server/network errors | "
            f"orders {events['order placed']:,} placed, {events['order rejected']:,} rejected | "
            f"deposits {events['deposit']:,} | restocks {events['restock']:,} "
            f"(+{events['restocked units']:,} units) | shipped {events['shipped']:,}, "
            f"delivered {events['delivered']:,} | reviews {events['review']:,}"
        ]

        lines.append(f"  {'endpoint':<44}{'count':>7}{'p50':>8}{'p95':>8}{'max':>8}{'4xx':>6}{'5xx':>6}{'fail':>6}")
        for endpoint in sorted(statuses, key=lambda e: -sum(statuses[e].values())):
            counts, samples = statuses[endpoint], latency.get(endpoint, [])
            lines.append(
                f"  {endpoint:<44}{sum(counts.values()):>7}"
                f"{ms(percentile(samples, 50)):>8}{ms(percentile(samples, 95)):>8}"
                f"{ms(max(samples, default=0)):>8}"
                f"{sum(n for s, n in counts.items() if 400 <= s < 500):>6}"
                f"{sum(n for s, n in counts.items() if s >= 500):>6}{counts[0]:>6}"
            )

        if detailed:
            reasons = sorted((k, v) for k, v in events.items() if k.startswith(("rejected:", "error:")))
            if reasons:
                lines.append("  why requests were turned down or failed:")
                lines += [f"    {v:>6}  {k}" for k, v in reasons]
        return "\n".join(lines)

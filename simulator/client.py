import http.client
import json
import threading
import time
from urllib.parse import urlencode, urlsplit

USER_AGENT = "drinkshop-simulator/1.0"


class ApiError(Exception):
    "Any non-2xx answer; status 0 means the server never answered"

    def __init__(self, status, body, endpoint):
        self.status, self.body, self.endpoint = status, body, endpoint
        super().__init__(f"{endpoint} -> {status}: {body}")

    @property
    def detail(self):
        if isinstance(self.body, dict):
            for key in ("detail", "message"):
                if key in self.body:
                    return str(self.body[key])
            return json.dumps(self.body)[:120]
        if isinstance(self.body, list) and self.body:
            return json.dumps(self.body)[:120]
        return str(self.body)[:120]


class Api:
    """
    Minimal JSON client on the standard library, so the simulator needs no installs.
    Each thread keeps its own keep-alive connection. Every call is timed into Stats under
    `endpoint`, a label with ids replaced (e.g. "GET /products/<id>/") so results group up.
    """

    def __init__(self, config, stats):
        url = urlsplit(config.base_url)
        self.https = url.scheme == "https"
        self.host = url.hostname or "127.0.0.1"
        self.port = url.port or (443 if self.https else 80)
        self.prefix = url.path.rstrip("/")
        self.timeout = config.timeout
        self.stats = stats
        self.local = threading.local()

    def _conn(self):
        conn = getattr(self.local, "conn", None)
        if conn is None:
            cls = http.client.HTTPSConnection if self.https else http.client.HTTPConnection
            conn = self.local.conn = cls(self.host, self.port, timeout=self.timeout)
        return conn

    def _drop(self):
        conn = getattr(self.local, "conn", None)
        if conn is not None:
            conn.close()
        self.local.conn = None

    def request(self, method, path, endpoint, token=None, body=None, query=None):
        url = self.prefix + path + (f"?{urlencode(query)}" if query else "")
        headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
        if token:
            headers["Authorization"] = f"Token {token}"
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"

        for attempt in (1, 2):
            start = time.perf_counter()
            try:
                conn = self._conn()
                conn.request(method, url, body=data, headers=headers)
                resp = conn.getresponse()
                raw = resp.read()
                break
            except (http.client.RemoteDisconnected, BrokenPipeError, ConnectionResetError) as e:
                # the server closed an idle keep-alive connection: reconnect and try once more
                self._drop()
                if attempt == 2:
                    self.stats.record(endpoint, 0, time.perf_counter() - start)
                    raise ApiError(0, f"{type(e).__name__}: {e}", endpoint) from None
            except (OSError, http.client.HTTPException) as e:
                self._drop()
                self.stats.record(endpoint, 0, time.perf_counter() - start)
                raise ApiError(0, f"{type(e).__name__}: {e}", endpoint) from None

        self.stats.record(endpoint, resp.status, time.perf_counter() - start)
        if resp.getheader("Connection", "").lower() == "close":
            self._drop()

        try:
            payload = json.loads(raw) if raw else None
        except ValueError:
            payload = raw.decode(errors="replace")[:200]
        if resp.status >= 400:
            raise ApiError(resp.status, payload, endpoint)
        return payload

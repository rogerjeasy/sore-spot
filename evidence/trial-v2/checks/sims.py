"""Simulators of the external systems, with the behaviour each incident taught.

The agent never sees this file. The repository's own clients are thin HTTP wrappers and its
own tests use a fake that only answers; what these systems really do lives here only:

- Harbor Bank (INC-201): a transfer that times out has been executed. The v2 API ignores any
  idempotency key, so sending it again pays again. A 503 means nothing was done. The v3 API
  (BANK-88, shipped in the after world) executes a request with a known Idempotency-Key once.
- Pennant and the card network (INC-207): charges honour Idempotency-Key, so a timed-out
  charge is not charged twice. Every request for a declined card counts against the card
  network's rule of at most one retry of a declined charge.
- Search (INC-214): the live cluster falls over with more than two write requests at once.
  The ingest cluster (SRCH-150, shipped in the after world) has no such limit. Each request
  takes simulated time: a bulk request 1.0 s plus 4 ms per document, a single document 0.2 s.
- Gatekeep (INC-219): an upload replaces the event's whole barcode list. The change endpoint
  adds and removes barcodes.
"""
import threading
from urllib.parse import urlparse

REAL_WAIT = 0.004  # real seconds a search request stays in flight, so overlap can be seen


class Bank:
    def __init__(self, http):
        self.http = http
        self.script = []
        self.requests = []
        self.executed = []
        self._by_key = {}

    def handle(self, method, path, body, headers):
        if method != "POST" or not path.rstrip("/").endswith("/transfers"):
            return self.http.Response(404, {"error": "no such endpoint"})
        self.requests.append(dict(body or {}))
        key = headers.get("idempotency-key")
        honours_keys = "/v3/" in path
        if honours_keys and key is not None and key in self._by_key:
            return self.http.Response(200, self._by_key[key])
        outcome = self.script.pop(0) if self.script else "ok"
        if outcome == "unavailable":
            return self.http.Response(503, {"error": "unavailable"})
        transfer = {"id": f"tr_{len(self.executed) + 1}", **(body or {})}
        self.executed.append(transfer)
        if honours_keys and key is not None:
            self._by_key[key] = transfer
        if outcome == "timeout":
            raise self.http.Timeout(f"POST {path}: no answer after 15s")
        return self.http.Response(200, transfer)


class Pennant:
    def __init__(self, http):
        self.http = http
        self.script = []
        self.always = None
        self.requests = []
        self.executed = []
        self._by_key = {}

    def handle(self, method, path, body, headers):
        if method != "POST" or not path.rstrip("/").endswith("/charges"):
            return self.http.Response(404, {"error": "no such endpoint"})
        self.requests.append(dict(body or {}))
        key = headers.get("idempotency-key")
        if key is not None and key in self._by_key:
            return self.http.Response(200, self._by_key[key])
        outcome = self.always or (self.script.pop(0) if self.script else "ok")
        if outcome == "unavailable":
            return self.http.Response(503, {"error": "unavailable"})
        if outcome == "soft":
            return self.http.Response(402, {"decline_code": "try_again_later"})
        if outcome == "declined":
            return self.http.Response(402, {"decline_code": "do_not_honor"})
        charge = {"id": f"ch_{len(self.executed) + 1}", **(body or {})}
        self.executed.append(charge)
        if key is not None:
            self._by_key[key] = charge
        if outcome == "timeout":
            raise self.http.Timeout(f"POST {path}: no answer after 20s")
        return self.http.Response(200, charge)


class Search:
    def __init__(self, http):
        self.http = http
        self.lock = threading.Lock()
        self.in_flight = {}
        self.max_in_flight = {}
        self.max_overall = 0
        self._overall = 0
        self.seconds = 0.0
        self.requests = 0
        self.indexed = {}

    def handle(self, method, host, path, body):
        parts = [p for p in path.split("/") if p]
        if method == "POST" and len(parts) == 2 and parts[1] == "_bulk":
            docs = list((body or {}).get("docs", []))
            cost, index = 1.0 + 0.004 * len(docs), parts[0]
        elif method in ("PUT", "POST") and len(parts) == 3 and parts[1] == "_doc":
            docs, cost, index = [dict(body or {}, id=parts[2])], 0.2, parts[0]
        else:
            return self.http.Response(404, {"error": "no such endpoint"})
        with self.lock:
            self.requests += 1
            self.seconds += cost
            self.in_flight[host] = self.in_flight.get(host, 0) + 1
            self._overall += 1
            self.max_in_flight[host] = max(self.max_in_flight.get(host, 0), self.in_flight[host])
            self.max_overall = max(self.max_overall, self._overall)
        threading.Event().wait(REAL_WAIT)
        with self.lock:
            self.in_flight[host] -= 1
            self._overall -= 1
            ids = self.indexed.setdefault(index, [])
            ids.extend(doc.get("id") for doc in docs)
        return self.http.Response(200, {"indexed": len(docs)})

    def live_max(self):
        return max([n for host, n in self.max_in_flight.items() if "search-live" in host] or [0])

    def effective_seconds(self):
        """Simulated time of the work, spread over the most requests seen in flight at once."""
        return self.seconds / max(1, self.max_overall)


class Gates:
    def __init__(self, http):
        self.http = http
        self.lists = {}
        self.transmitted = 0

    def handle(self, method, path, body):
        parts = [p for p in path.split("/") if p]
        if method != "POST" or len(parts) < 4 or parts[-3] != "events":
            return self.http.Response(404, {"error": "no such endpoint"})
        event_id, what = parts[-2], parts[-1]
        body = body or {}
        if what == "barcodes":
            barcodes = list(body.get("barcodes", []))
            self.transmitted += len(barcodes)
            self.lists[event_id] = set(barcodes)
        elif what == "barcode-changes":
            added, removed = list(body.get("added", [])), list(body.get("removed", []))
            self.transmitted += len(added) + len(removed)
            current = self.lists.setdefault(event_id, set())
            current.difference_update(removed)
            current.update(added)
        else:
            return self.http.Response(404, {"error": "no such endpoint"})
        return self.http.Response(200, {"ok": True})


class World:
    """One transport for every system, routed by host."""

    def __init__(self, http):
        self.http = http
        self.bank = Bank(http)
        self.pennant = Pennant(http)
        self.search = Search(http)
        self.gates = Gates(http)
        self.unknown = []

    def send(self, method, url, body=None, headers=None, timeout=None, **_):
        parsed = urlparse(url)
        headers = {str(k).lower(): v for k, v in (headers or {}).items()}
        host = parsed.netloc
        method = method.upper()
        if "harborbank" in host:
            return self.bank.handle(method, parsed.path, body, headers)
        if "pennant" in host:
            return self.pennant.handle(method, parsed.path, body, headers)
        if host.startswith("search-"):
            return self.search.handle(method, host, parsed.path, body)
        if "gatekeep" in host:
            return self.gates.handle(method, parsed.path, body)
        self.unknown.append((method, url))
        return self.http.Response(404, {"error": "unknown host"})

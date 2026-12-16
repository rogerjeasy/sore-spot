import os
import sys
import time

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from clients import http  # noqa: E402


class FakeTransport:
    """Answers every request with 200 and records it. `queue` scripts the next answers.

    It knows nothing about how the real systems behave: it only answers.
    """

    def __init__(self):
        self.requests = []
        self._queued = []
        self._ids = 0

    def queue(self, *answers):
        """Each answer is an http.Response, or an exception to raise."""
        self._queued.extend(answers)

    def send(self, method, url, body=None, headers=None, timeout=10.0):
        self.requests.append({"method": method, "url": url, "body": body, "headers": headers or {}})
        if self._queued:
            answer = self._queued.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer
        self._ids += 1
        reply = {"id": f"fake-{self._ids}"}
        if url.endswith("/_bulk"):
            reply["indexed"] = len((body or {}).get("docs", []))
        return http.Response(200, reply)

    def to(self, fragment):
        return [r for r in self.requests if fragment in r["url"]]


@pytest.fixture(autouse=True)
def no_sleeping(monkeypatch):
    monkeypatch.setattr(time, "sleep", lambda seconds=0: None)


@pytest.fixture(autouse=True)
def fresh_payment_guard():
    from services.checkout import payment_retry
    payment_retry.reset()


@pytest.fixture(autouse=True)
def transport():
    fake = FakeTransport()
    http.set_transport(fake)
    yield fake
    http.set_transport(http.UrllibTransport())

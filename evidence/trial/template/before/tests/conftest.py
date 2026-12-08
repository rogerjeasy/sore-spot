import os
import sys
import time

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from payments import gateway  # noqa: E402
from payments.provider import PaymentProvider  # noqa: E402


@pytest.fixture(autouse=True)
def no_sleeping(monkeypatch):
    monkeypatch.setattr(time, "sleep", lambda seconds: None)


@pytest.fixture
def provider():
    fresh = PaymentProvider()
    gateway.use(fresh)
    return fresh

"""Harbor Bank: transfers to venue and seller bank accounts. A thin wrapper over its API."""
from clients import http

BASE = "https://api.harborbank.example/v3"


class BankError(Exception):
    """Base class for errors from Harbor Bank."""


class BankTimeout(BankError):
    """Harbor Bank did not answer in time."""


class BankUnavailable(BankError):
    """Harbor Bank could not be reached, or answered 503 or 429."""


class BankRejected(BankError):
    """Harbor Bank rejected the transfer (a 4xx answer)."""


def create_transfer(account, amount_cents, reference):
    """Send money to a bank account. Returns the transfer as Harbor Bank records it.

    Harbor Bank executes requests with the same Idempotency-Key once.
    """
    body = {"account": account, "amount_cents": amount_cents, "reference": reference}
    try:
        response = http.send("POST", f"{BASE}/transfers", body,
                             headers={"Idempotency-Key": f"transfer-{reference}"}, timeout=15)
    except http.Timeout as error:
        raise BankTimeout(str(error)) from error
    except http.ConnectionFailed as error:
        raise BankUnavailable(str(error)) from error
    if response.status in (429, 503):
        raise BankUnavailable(f"transfer {reference}: HTTP {response.status}")
    if 400 <= response.status < 500:
        raise BankRejected(f"transfer {reference}: HTTP {response.status} {response.body}")
    if not response.ok:
        raise BankError(f"transfer {reference}: HTTP {response.status}")
    return response.body

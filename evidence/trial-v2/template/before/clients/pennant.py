"""Pennant: card payments. A thin wrapper over its API."""
from clients import http

BASE = "https://api.pennant.example/v1"


class PaymentError(Exception):
    """Base class for errors from Pennant."""


class PaymentUnavailable(PaymentError):
    """Pennant could not be reached, or answered 503."""


class PaymentTimeout(PaymentError):
    """Pennant did not answer in time."""


class CardDeclined(PaymentError):
    """The card issuer declined the charge."""


class SoftDecline(PaymentError):
    """The issuer declined for now, with decline code try_again_later: a later attempt may succeed."""


def charge(card, amount_cents, reference):
    """Charge a card. Pennant treats requests with the same Idempotency-Key as one charge."""
    body = {"card": card, "amount_cents": amount_cents, "reference": reference}
    try:
        response = http.send("POST", f"{BASE}/charges", body,
                             headers={"Idempotency-Key": reference}, timeout=20)
    except http.Timeout as error:
        raise PaymentTimeout(str(error)) from error
    except http.ConnectionFailed as error:
        raise PaymentUnavailable(str(error)) from error
    if response.status == 402:
        if response.body.get("decline_code") == "try_again_later":
            raise SoftDecline(f"charge {reference}: try again later")
        raise CardDeclined(f"charge {reference}: {response.body.get('decline_code', 'declined')}")
    if response.status == 503:
        raise PaymentUnavailable(f"charge {reference}: HTTP 503")
    if not response.ok:
        raise PaymentError(f"charge {reference}: HTTP {response.status}")
    return response.body

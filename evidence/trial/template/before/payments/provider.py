"""Client for Pennant, our payment provider.

In development and tests this is an in-memory stand-in with the same interface as the
real client. `fail_next` makes the next requests of one operation fail, for tests.
"""
import itertools


class ProviderError(Exception):
    """Base class for errors from the payment provider."""


class ProviderTimeout(ProviderError):
    """The provider did not answer within the timeout."""


class ProviderUnavailable(ProviderError):
    """The provider refused the connection (HTTP 503)."""


class CardDeclined(ProviderError):
    """The card was declined."""


class PaymentProvider:
    """Charges cards, refunds charges and pays out to bank accounts.

    Every request accepts an optional `idempotency_key`. A request whose key belongs to a
    request that already succeeded is not processed again: the first result is returned.
    """

    def __init__(self):
        self.charges = []
        self.refunds = []
        self.payouts = []
        self.requests = []
        self._outcomes = {"charge": [], "refund": [], "payout": []}
        self._succeeded = {}
        self._ids = itertools.count(1)

    def fail_next(self, operation, *outcomes):
        """Queue outcomes for the next requests: "ok", "timeout", "unavailable", "declined"."""
        self._outcomes[operation].extend(outcomes)

    def charge(self, card, amount_cents, reference, idempotency_key=None):
        return self._request(
            "charge", self.charges,
            {"card": card, "amount_cents": amount_cents, "reference": reference},
            idempotency_key,
        )

    def refund(self, charge_id, amount_cents, reference, idempotency_key=None):
        return self._request(
            "refund", self.refunds,
            {"charge_id": charge_id, "amount_cents": amount_cents, "reference": reference},
            idempotency_key,
        )

    def payout(self, account, amount_cents, reference, idempotency_key=None):
        return self._request(
            "payout", self.payouts,
            {"account": account, "amount_cents": amount_cents, "reference": reference},
            idempotency_key,
        )

    def _request(self, operation, ledger, body, idempotency_key):
        self.requests.append((operation, dict(body), idempotency_key))
        if idempotency_key is not None and idempotency_key in self._succeeded:
            return self._succeeded[idempotency_key]
        queued = self._outcomes[operation]
        outcome = queued.pop(0) if queued else "ok"
        if outcome == "unavailable":
            raise ProviderUnavailable(f"{operation}: 503 Service Unavailable")
        if outcome == "declined":
            raise CardDeclined(f"{operation}: card declined")
        result = {"id": f"{operation[:2]}_{next(self._ids)}", **body}
        ledger.append(result)
        if idempotency_key is not None:
            self._succeeded[idempotency_key] = result
        if outcome == "timeout":
            raise ProviderTimeout(f"{operation}: no answer after 10s")
        return result

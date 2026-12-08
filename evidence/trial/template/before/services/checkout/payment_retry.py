"""Taking payment for a basket at checkout."""
import time

from payments import gateway
from payments.provider import CardDeclined, ProviderTimeout, ProviderUnavailable

# @@INC-142@@
MAX_RETRIES = 1
RETRY_DELAY_SECONDS = 0.5
GUARD_WINDOW_SECONDS = 600

_recent_attempts = {}


class PaymentFailed(Exception):
    """The basket was not paid for. The message is safe to show the customer."""


def _refuse_repeat_charge(basket_id, now):
    """Refuse a second charge for the same basket within ten minutes."""
    # @@INC-142@@
    last = _recent_attempts.get(basket_id)
    if last is not None and now - last < GUARD_WINDOW_SECONDS:
        raise PaymentFailed("A payment for this basket is already being processed. Please wait.")
    _recent_attempts[basket_id] = now


def pay_for_basket(basket, card):
    """Charge the card for the basket. Returns the provider's charge."""
    _refuse_repeat_charge(basket.id, time.time())
    retries = 0
    while True:
        try:
            return gateway.charge(card, basket.total_cents, reference=basket.id)
        except ProviderUnavailable:
            if retries >= MAX_RETRIES:
                raise PaymentFailed("We could not reach the payment provider. Please try again.")
            retries += 1
            time.sleep(RETRY_DELAY_SECONDS)
        except ProviderTimeout:
            raise PaymentFailed("The payment provider did not answer. Please try again.")
        except CardDeclined:
            raise PaymentFailed("Your card was declined.")

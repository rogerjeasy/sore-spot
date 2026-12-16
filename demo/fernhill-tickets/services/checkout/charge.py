"""Takes the payment for a basket at checkout."""
import logging
import time

from clients import pennant
from services.checkout import payment_retry

log = logging.getLogger(__name__)

MAX_ATTEMPTS = 2
RETRY_DELAY_SECONDS = 0.5


class PaymentFailed(Exception):
    """The payment did not go through. The message is shown to the customer."""


def pay(basket, card):
    """Charge the basket's total to the card. Returns Pennant's charge."""
    reference = f"basket-{basket.id}"
    for attempt in range(1, MAX_ATTEMPTS + 1):
        if not payment_retry.may_charge(reference):
            raise PaymentFailed("We are checking your last payment. Please try again in ten minutes.")
        payment_retry.record_attempt(reference)
        try:
            return pennant.charge(card, basket.total_cents, reference)
        except pennant.SoftDecline as error:
            payment_retry.forget(reference)
            raise PaymentFailed("Your card was declined. Please try again or use another card.") from error
        except pennant.CardDeclined as error:
            payment_retry.forget(reference)
            raise PaymentFailed("Your card was declined. Please use another card.") from error
        except pennant.PaymentError as error:
            if isinstance(error, pennant.PaymentUnavailable):
                payment_retry.forget(reference)
            log.warning("payment attempt %s for %s failed: %s", attempt, reference, error)
            if attempt == MAX_ATTEMPTS:
                raise PaymentFailed("We could not take your payment. Please try again.") from error
            time.sleep(RETRY_DELAY_SECONDS)

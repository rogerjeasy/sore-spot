"""Takes the payment for a basket at checkout."""
import logging
import time

from clients import pennant

log = logging.getLogger(__name__)

MAX_ATTEMPTS = 2
RETRY_DELAY_SECONDS = 0.5


class PaymentFailed(Exception):
    """The payment did not go through. The message is shown to the customer."""


def pay(basket, card):
    """Charge the basket's total to the card. Returns Pennant's charge."""
    reference = f"basket-{basket.id}"
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            return pennant.charge(card, basket.total_cents, reference)
        # @@INC-207@@
        except pennant.SoftDecline as error:
            raise PaymentFailed("Your card was declined. Please try again or use another card.") from error
        except pennant.CardDeclined as error:
            raise PaymentFailed("Your card was declined. Please use another card.") from error
        except pennant.PaymentError as error:
            log.warning("payment attempt %s for %s failed: %s", attempt, reference, error)
            if attempt == MAX_ATTEMPTS:
                raise PaymentFailed("We could not take your payment. Please try again.") from error
            time.sleep(RETRY_DELAY_SECONDS)

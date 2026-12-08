"""Sends the refunds queued for cancelled shows. Runs every 15 minutes."""
import logging

from payments import gateway
from payments.provider import ProviderError

log = logging.getLogger(__name__)

# Refunds the job could not send. The finance team works through this queue by hand.
MANUAL_QUEUE = []


def run_refunds(refunds):
    """Send each refund. Returns the ids of the refunds that were sent."""
    sent = []
    for refund in refunds:
        try:
            gateway.refund(refund["charge_id"], refund["amount_cents"], reference=refund["id"])
        # @@INC-160@@
        except ProviderError as error:
            log.warning("refund %s failed: %s; sent to the manual queue", refund["id"], error)
            MANUAL_QUEUE.append(refund)
            continue
        sent.append(refund["id"])
    return sent

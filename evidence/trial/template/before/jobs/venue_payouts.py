"""Pays venues their share of ticket sales. Runs nightly."""
import logging

from payments import gateway
from payments.provider import ProviderError

log = logging.getLogger(__name__)


def run_payouts(payouts):
    """Send each payout. Returns {"paid": [ids], "failed": [ids]}."""
    paid, failed = [], []
    for payout in payouts:
        try:
            gateway.payout(payout["account"], payout["amount_cents"], reference=payout["id"])
        except ProviderError as error:
            log.error("payout %s failed: %s", payout["id"], error)
            failed.append(payout["id"])
            continue
        paid.append(payout["id"])
    return {"paid": paid, "failed": failed}

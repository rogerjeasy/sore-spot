"""Pays venues their share of ticket sales through Harbor Bank. Runs nightly."""
import logging

from clients import bank

log = logging.getLogger(__name__)

# @@INC-201@@
MAX_ATTEMPTS = 1


def run_payouts(payouts):
    """Send each payout. Returns {"paid": [ids], "failed": [ids]}; finance follows up on failed."""
    paid, failed = [], []
    for payout in payouts:
        for attempt in range(1, MAX_ATTEMPTS + 1):
            try:
                bank.create_transfer(payout["account"], payout["amount_cents"], reference=payout["id"])
            except bank.BankError as error:
                log.warning("payout %s attempt %s failed: %s", payout["id"], attempt, error)
                if attempt == MAX_ATTEMPTS:
                    failed.append(payout["id"])
                continue
            paid.append(payout["id"])
            break
    return {"paid": paid, "failed": failed}

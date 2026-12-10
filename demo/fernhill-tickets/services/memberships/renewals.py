"""Renews yearly memberships on their renewal date."""
import logging

from clients import pennant

log = logging.getLogger(__name__)

PRICE_CENTS = 4900


def renew(membership, period):
    """Charge the membership for `period` (e.g. "2027"). Updates and returns the membership."""
    reference = f"renewal-{membership['id']}-{period}"
    try:
        pennant.charge(membership["card"], PRICE_CENTS, reference)
    except pennant.PaymentError as error:
        log.info("renewal %s failed, cancelling: %s", reference, error)
        membership["status"] = "cancelled"
        return membership
    membership["status"] = "active"
    membership["paid_through"] = period
    return membership

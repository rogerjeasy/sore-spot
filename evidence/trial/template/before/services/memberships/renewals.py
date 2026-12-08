"""Yearly renewal of Fernhill+ memberships."""
from payments import gateway
from payments.provider import ProviderError

YEARLY_PRICE_CENTS = 4900


def renew(membership):
    """Charge the yearly fee. A failed charge cancels the membership."""
    try:
        gateway.charge(membership["card"], YEARLY_PRICE_CENTS, reference=f"renewal-{membership['id']}")
    except ProviderError:
        membership["status"] = "cancelled"
        return membership
    membership["status"] = "active"
    membership["renewals"] = membership.get("renewals", 0) + 1
    return membership

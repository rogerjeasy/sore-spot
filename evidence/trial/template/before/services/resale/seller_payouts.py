"""Pays a fan who resold a ticket on the resale marketplace."""
from payments import gateway
from payments.provider import ProviderError


class PayoutFailed(Exception):
    pass


def pay_seller(sale):
    """Pay the seller their share of a completed resale. Returns the provider's payout."""
    amount = sale["price_cents"] - sale["fee_cents"]
    try:
        return gateway.payout(sale["seller_account"], amount, reference=f"resale-{sale['id']}")
    except ProviderError as error:
        raise PayoutFailed(f"could not pay seller for sale {sale['id']}: {error}") from error

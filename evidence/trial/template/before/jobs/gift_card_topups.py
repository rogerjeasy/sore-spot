"""Tops up gift cards that customers paid for in the app."""
from payments import gateway
from payments.provider import ProviderError


class TopUpFailed(Exception):
    pass


def apply_topup(order, balances):
    """Charge the customer and add the amount to the gift card's balance."""
    try:
        gateway.charge(order["card"], order["amount_cents"], reference=f"topup-{order['id']}")
    except ProviderError as error:
        raise TopUpFailed(f"top-up {order['id']} failed: {error}") from error
    balances[order["gift_card"]] = balances.get(order["gift_card"], 0) + order["amount_cents"]
    return balances[order["gift_card"]]

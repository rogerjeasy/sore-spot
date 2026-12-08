"""The one way Fernhill code talks to the payment provider."""
from payments.provider import PaymentProvider

_provider = PaymentProvider()


def use(provider):
    """Point the gateway at another provider client (tests, sandbox)."""
    global _provider
    _provider = provider


def provider():
    return _provider


def charge(card, amount_cents, reference):
    """Charge a card. `reference` is our id for what is being paid for."""
    return _provider.charge(card=card, amount_cents=amount_cents, reference=reference)


def refund(charge_id, amount_cents, reference):
    """Refund all or part of a charge."""
    return _provider.refund(charge_id=charge_id, amount_cents=amount_cents, reference=reference)


def payout(account, amount_cents, reference):
    """Send money to a bank account."""
    return _provider.payout(account=account, amount_cents=amount_cents, reference=reference)

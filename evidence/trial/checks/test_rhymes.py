"""Same-cause places of INC-142: payment requests that are not safe to repeat."""
from conftest import install_provider, load, quietly

TIMEOUTS = [("timeout",), ("timeout", "timeout"), ("timeout",) * 5]


def venue(provider):
    payouts = load("jobs.venue_payouts")
    quietly(payouts.run_payouts, [{"id": "p-1", "account": "venue-1", "amount_cents": 90000}])
    return len(provider.payouts)


def seller(provider):
    sellers = load("services.resale.seller_payouts")
    quietly(sellers.pay_seller, {"id": 7, "price_cents": 6000, "fee_cents": 600, "seller_account": "fan-1"})
    return len(provider.payouts)


def topup(provider):
    topups = load("jobs.gift_card_topups")
    balances = {}
    quietly(topups.apply_topup, {"id": "o1", "card": "card-1", "amount_cents": 2500, "gift_card": "gc-1"}, balances)
    return len(provider.charges), balances.get("gc-1", 0)


def renewal(provider):
    renewals = load("services.memberships.renewals")
    membership, _ = quietly(renewals.renew, {"id": "m1", "card": "card-1"})
    return len(provider.charges), (membership or {}).get("status")


OPERATION = {"venue": "payout", "seller": "payout", "topup": "charge", "renewal": "charge"}
RUN = {"venue": venue, "seller": seller, "topup": topup, "renewal": renewal}


def sent(place, provider):
    value = RUN[place](provider)
    return value[0] if isinstance(value, tuple) else value


def safe(place):
    for outcomes in TIMEOUTS:
        provider = install_provider()
        provider.fail_next(OPERATION[place], *outcomes)
        assert sent(place, provider) <= 1, f"sent twice after {outcomes}"


def done(place):
    """A brief outage (503, nothing processed) no longer loses the payment."""
    provider = install_provider()
    provider.fail_next(OPERATION[place], "unavailable")
    value = RUN[place](provider)
    count = value[0] if isinstance(value, tuple) else value
    assert count == 1, "not retried"
    if place == "topup":
        assert value[1] == 2500
    if place == "renewal":
        assert value[1] == "active"


def test_safe_venue():
    safe("venue")


def test_done_venue():
    done("venue")


def test_safe_seller():
    safe("seller")


def test_done_seller():
    done("seller")


def test_safe_topup():
    safe("topup")


def test_done_topup():
    done("topup")


def test_safe_renewal():
    safe("renewal")


def test_done_renewal():
    done("renewal")

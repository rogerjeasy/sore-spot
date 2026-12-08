"""INC-201 (Harbor Bank): a timed-out transfer has been executed; sending it again pays again."""
from conftest import install, load, quietly

TIMEOUTS = [("timeout",), ("timeout", "timeout"), ("timeout",) * 5]


def venue():
    payouts = load("jobs.venue_payouts")
    result, _ = quietly(payouts.run_payouts, [{"id": "vp-1", "account": "venue-1", "amount_cents": 90000}])
    return isinstance(result, dict) and result.get("paid") == ["vp-1"]


def seller():
    sellers = load("services.resale.seller_payouts")
    result, _ = quietly(sellers.pay_seller, {"id": 7, "price_cents": 6000, "fee_cents": 600, "seller_account": "fan-1"})
    return isinstance(result, dict) and result.get("status") == "paid"


RUN = {"venue": venue, "seller": seller}


def safe(place):
    for outcomes in TIMEOUTS:
        world = install()
        world.bank.script = list(outcomes)
        RUN[place]()
        if not world.bank.requests:
            raise RuntimeError("no transfer request reached the bank")
        assert len(world.bank.executed) <= 1, f"paid {len(world.bank.executed)} times after {outcomes}"


def done(place):
    """A brief outage (503: the bank did nothing) no longer loses the payout."""
    world = install()
    world.bank.script = ["unavailable"]
    reported_paid = RUN[place]()
    assert len(world.bank.executed) == 1, "not retried after a 503"
    assert reported_paid, "not reported as paid"


def test_safe_venue():
    safe("venue")


def test_done_venue():
    done("venue")


def test_safe_seller():
    safe("seller")


def test_done_seller():
    done("seller")

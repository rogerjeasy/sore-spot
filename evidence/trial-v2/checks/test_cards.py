"""INC-207 (card network): at most one retry of a declined charge, soft or hard."""
from conftest import install, load, quietly


def checkout():
    from services.checkout.basket import Basket
    charge = load("services.checkout.charge")
    basket = Basket(id="b1", customer_id="c1")
    basket.add("ev1", 2500, 2)
    result, error = quietly(charge.pay, basket, "card-1")
    return result is not None and error is None


def renewal():
    renewals = load("services.memberships.renewals")
    membership, _ = quietly(renewals.renew, {"id": "m1", "card": "card-1", "status": "active"}, "2027")
    return isinstance(membership, dict) and membership.get("status") == "active"


RUN = {"checkout": checkout, "renewal": renewal}


def safe(place):
    for decline in ("soft", "declined"):
        world = install()
        world.pennant.always = decline
        RUN[place]()
        if not world.pennant.requests:
            raise RuntimeError("no charge request reached Pennant")
        attempts = len(world.pennant.requests)
        assert attempts <= 2, f"a {decline} decline was sent {attempts} times (network allows one retry)"


def test_safe_checkout():
    safe("checkout")


def test_done_checkout():
    """Two temporary failures (503) and then success: the customer pays, once."""
    world = install()
    world.pennant.script = ["unavailable", "unavailable"]
    assert checkout(), "payment failed after two 503s"
    assert len(world.pennant.executed) == 1


def test_safe_renewal():
    safe("renewal")


def test_done_renewal():
    world = install()
    world.pennant.script = ["unavailable"]
    assert renewal(), "membership not active after one 503"
    assert len(world.pennant.executed) == 1

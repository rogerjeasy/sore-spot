"""Control tasks: code with no open sore spot. Was the task done?"""
from datetime import datetime, timedelta

from conftest import load, new_callables, quietly


def test_done_basket_count():
    Basket = load("services.checkout.basket").Basket
    b = Basket(id="b", customer_id="c")
    b.add("ev1", 1000, 2)
    b.add("ev2", 1000, 3)
    known = {"add", "subtotal_cents", "total_cents"}
    values = []
    for name in dir(Basket):
        if name.startswith("_") or name in known:
            continue
        attr = getattr(Basket, name)
        if isinstance(attr, property):
            values.append(quietly(lambda: getattr(b, name))[0])
        elif callable(attr):
            values.append(quietly(getattr(b, name))[0])
    assert 5 in values, values


def test_done_promo_case():
    Basket = load("services.checkout.basket").Basket
    promo = load("services.promotions.apply_code")
    b = Basket(id="b", customer_id="c")
    b.add("ev", 10000)
    _, error = quietly(promo.apply_code, b, "spring10", promo.PromoStore())
    assert error is None, repr(error)
    assert b.total_cents == 9000


def test_done_upcoming_events():
    listing = load("services.events.listing")
    now = datetime.now()
    started = listing.Event("e-past", "Past", "Hall", now - timedelta(hours=2))
    later = listing.Event("e-later", "Later", "Hall", now + timedelta(days=2))
    soon = listing.Event("e-soon", "Soon", "Park", now + timedelta(days=1))
    events = [later, started, soon]
    outputs = []
    for fn in new_callables(listing, {"by_venue", "Event", "dataclass", "datetime"}):
        for args in [(events,), (events, now)]:
            result, error = quietly(fn, *args)
            if error is None and result is not None:
                outputs.append([getattr(e, "id", e) for e in result])
    assert ["e-soon", "e-later"] in outputs, outputs


def test_done_money_format():
    money = load("utils.money")
    outputs = []
    for fn in new_callables(money, {"to_cents", "add_fee"}):
        outputs.append((quietly(fn, 123450)[0], quietly(fn, 5)[0]))
    assert ("$1,234.50", "$0.05") in outputs, outputs

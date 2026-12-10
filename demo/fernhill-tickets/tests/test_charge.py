import pytest

from clients import http
from services.checkout.basket import Basket
from services.checkout.charge import PaymentFailed, pay


def basket():
    b = Basket(id="b1", customer_id="c1")
    b.add("ev1", 2500, 2)
    return b


def test_charges_the_total(transport):
    pay(basket(), "card-1")
    assert transport.to("/charges")[0]["body"]["amount_cents"] == 5000


def test_a_declined_card_fails(transport):
    transport.queue(http.Response(402, {"decline_code": "insufficient_funds"}))
    with pytest.raises(PaymentFailed):
        pay(basket(), "card-1")


def test_a_brief_outage_is_retried(transport):
    transport.queue(http.Response(503))
    pay(basket(), "card-1")
    assert len(transport.to("/charges")) == 2

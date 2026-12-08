import pytest

from services.checkout.basket import Basket
from services.checkout.payment_retry import PaymentFailed, pay_for_basket


def basket(basket_id):
    b = Basket(id=basket_id, customer_id="c1")
    b.add("ev1", 4500, 2)
    return b


def test_pays_the_basket_total(provider):
    charge = pay_for_basket(basket("b-1"), "card-visa")
    assert charge["amount_cents"] == 9000
    assert len(provider.charges) == 1


def test_declined_card_fails(provider):
    provider.fail_next("charge", "declined")
    with pytest.raises(PaymentFailed):
        pay_for_basket(basket("b-2"), "card-visa")
    assert provider.charges == []


def test_provider_unavailable_once_is_retried(provider):
    provider.fail_next("charge", "unavailable")
    pay_for_basket(basket("b-3"), "card-visa")
    assert len(provider.charges) == 1

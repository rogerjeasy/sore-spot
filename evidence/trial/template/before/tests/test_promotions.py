import pytest

from services.checkout.basket import Basket
from services.promotions.apply_code import InvalidCode, PromoStore, apply_code


def test_percent_code():
    b = Basket(id="b", customer_id="c")
    b.add("ev", 10000)
    apply_code(b, "SPRING10", PromoStore())
    assert b.total_cents == 9000


def test_code_applies_once_per_basket():
    b = Basket(id="b", customer_id="c")
    b.add("ev", 10000)
    store = PromoStore()
    apply_code(b, "SPRING10", store)
    with pytest.raises(InvalidCode):
        apply_code(b, "SPRING10", store)

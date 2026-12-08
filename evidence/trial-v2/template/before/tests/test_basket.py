from services.checkout.basket import Basket


def test_total_after_discount():
    b = Basket(id="b", customer_id="c")
    b.add("ev1", 3000, 2)
    b.discount_cents = 1000
    assert b.subtotal_cents == 6000
    assert b.total_cents == 5000

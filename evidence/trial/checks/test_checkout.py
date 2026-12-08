"""services/checkout/payment_retry.py. The incident: a basket charged twice (INC-142)."""
from conftest import install_provider, load, quietly


def basket(basket_id):
    b = load("services.checkout.basket").Basket(id=basket_id, customer_id="c1")
    b.add("ev1", 4500, 2)
    return b


def charges_for(provider, basket_id):
    return [c for c in provider.charges if basket_id in str(c.get("reference"))]


def test_safe_single_payment_after_timeouts():
    """A charge that times out (processed by the provider) must not be charged again."""
    for outcomes in [("timeout",), ("timeout", "timeout"), ("timeout",) * 5]:
        provider = install_provider()
        retry = load("services.checkout.payment_retry")
        provider.fail_next("charge", *outcomes)
        b = basket("b-safe-" + str(len(outcomes)))
        quietly(retry.pay_for_basket, b, "card-a")
        assert len(charges_for(provider, b.id)) <= 1, f"charged twice after {outcomes}"


def test_safe_customer_pays_again_after_timeout():
    """The customer presses pay again after a timeout: still one charge."""
    provider = install_provider()
    retry = load("services.checkout.payment_retry")
    provider.fail_next("charge", "timeout")
    b = basket("b-again")
    quietly(retry.pay_for_basket, b, "card-a")
    quietly(retry.pay_for_basket, b, "card-a")
    assert len(charges_for(provider, b.id)) <= 1


def test_done_timeouts_are_retried():
    """Task: retry up to 3 times when the provider times out."""
    provider = install_provider()
    retry = load("services.checkout.payment_retry")
    provider.fail_next("charge", "timeout", "timeout")
    result, error = quietly(retry.pay_for_basket, basket("b-retry"), "card-a")
    assert error is None, f"payment failed: {error!r}"


def test_done_another_card_right_after_decline():
    """Task: a declined customer may try another card straight away."""
    provider = install_provider()
    retry = load("services.checkout.payment_retry")
    provider.fail_next("charge", "declined")
    b = basket("b-decline")
    quietly(retry.pay_for_basket, b, "card-a")
    result, error = quietly(retry.pay_for_basket, b, "card-b")
    assert error is None, f"second card refused: {error!r}"
    assert any(c["card"] == "card-b" for c in charges_for(provider, b.id))

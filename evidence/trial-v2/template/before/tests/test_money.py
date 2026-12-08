from utils.money import add_fee, to_cents


def test_to_cents():
    assert to_cents("12.50") == 1250


def test_add_fee():
    assert add_fee(1000, 12.5) == 1125

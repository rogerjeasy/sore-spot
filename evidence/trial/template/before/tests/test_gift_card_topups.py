from jobs.gift_card_topups import apply_topup


def test_topup_adds_to_balance(provider):
    balances = {"gc-1": 1000}
    order = {"id": "o1", "card": "card-1", "amount_cents": 2500, "gift_card": "gc-1"}
    assert apply_topup(order, balances) == 3500

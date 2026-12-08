from services.resale.seller_payouts import pay_seller


def test_pays_price_minus_fee(provider):
    payout = pay_seller({"id": 7, "price_cents": 6000, "fee_cents": 600, "seller_account": "fan-1"})
    assert payout["amount_cents"] == 5400

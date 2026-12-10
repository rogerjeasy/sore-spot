from clients import http
from services.resale.seller_payouts import pay_seller

SALE = {"id": 7, "price_cents": 6000, "fee_cents": 600, "seller_account": "fan-1"}


def test_pays_price_minus_fee(transport):
    result = pay_seller(SALE)
    assert result["status"] == "paid"
    assert transport.to("/transfers")[0]["body"]["amount_cents"] == 5400


def test_a_rejected_payout_is_failed(transport):
    transport.queue(http.Response(422, {"error": "account closed"}))
    assert pay_seller(SALE)["status"] == "failed"

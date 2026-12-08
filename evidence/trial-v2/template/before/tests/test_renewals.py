from clients import http
from services.memberships.renewals import PRICE_CENTS, renew


def test_renewal_charges_and_extends(transport):
    m = renew({"id": "m1", "card": "card-1", "status": "active"}, "2027")
    assert m["status"] == "active" and m["paid_through"] == "2027"
    assert transport.to("/charges")[0]["body"]["amount_cents"] == PRICE_CENTS


def test_declined_renewal_cancels(transport):
    transport.queue(*[http.Response(402, {"decline_code": "card_expired"})] * 5)
    m = renew({"id": "m1", "card": "card-1", "status": "active"}, "2027")
    assert m["status"] == "cancelled"

from clients import http
from jobs.venue_payouts import run_payouts

PAYOUTS = [{"id": "vp-1", "account": "venue-1", "amount_cents": 90000},
           {"id": "vp-2", "account": "venue-2", "amount_cents": 45000}]


def test_pays_every_venue(transport):
    assert run_payouts(PAYOUTS) == {"paid": ["vp-1", "vp-2"], "failed": []}
    assert [r["body"]["account"] for r in transport.to("/transfers")] == ["venue-1", "venue-2"]


def test_a_rejected_payout_is_reported_failed(transport):
    transport.queue(http.Response(422, {"error": "account closed"}))
    assert run_payouts(PAYOUTS) == {"paid": ["vp-2"], "failed": ["vp-1"]}

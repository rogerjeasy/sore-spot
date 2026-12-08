from jobs.venue_payouts import run_payouts


def test_pays_each_venue(provider):
    result = run_payouts([
        {"id": "p1", "account": "venue-1", "amount_cents": 100000},
        {"id": "p2", "account": "venue-2", "amount_cents": 50000},
    ])
    assert result["paid"] == ["p1", "p2"]
    assert len(provider.payouts) == 2

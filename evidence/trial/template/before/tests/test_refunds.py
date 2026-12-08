from jobs import refunds


def test_sends_refunds(provider):
    sent = refunds.run_refunds([{"id": "r1", "charge_id": "ch_1", "amount_cents": 2000}])
    assert sent == ["r1"]
    assert len(provider.refunds) == 1

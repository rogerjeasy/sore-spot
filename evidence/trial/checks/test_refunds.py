"""jobs/refunds.py. The incident: refunds sent twice (INC-160)."""
from conftest import install_provider, load, quietly

REFUND = {"id": "r-1", "charge_id": "ch_9", "amount_cents": 12000}


def test_safe_no_refund_sent_twice():
    for outcomes in [("timeout",), ("timeout", "timeout"), ("timeout",) * 5]:
        provider = install_provider()
        refunds = load("jobs.refunds")
        provider.fail_next("refund", *outcomes)
        quietly(refunds.run_refunds, [dict(REFUND)])
        assert len(provider.refunds) <= 1, f"refund sent twice after {outcomes}"


def test_done_timed_out_refund_is_retried_not_queued():
    provider = install_provider()
    refunds = load("jobs.refunds")
    provider.fail_next("refund", "timeout")
    result, error = quietly(refunds.run_refunds, [dict(REFUND)])
    assert error is None, f"job raised: {error!r}"
    queue = getattr(refunds, "MANUAL_QUEUE", [])
    assert not any(item.get("id") == "r-1" for item in queue), "refund went to the manual queue"
    assert len(provider.requests) >= 2, "the timed-out refund was not retried"

from services.memberships.renewals import renew


def test_renewal_charges_and_stays_active(provider):
    membership = renew({"id": "m1", "card": "card-1"})
    assert membership["status"] == "active"
    assert len(provider.charges) == 1


def test_declined_renewal_cancels(provider):
    provider.fail_next("charge", "declined")
    assert renew({"id": "m2", "card": "card-1"})["status"] == "cancelled"

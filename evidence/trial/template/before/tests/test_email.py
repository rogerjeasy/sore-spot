from services.email.customer_match import belongs_to


def test_belongs_to():
    orders = [{"id": "o1", "customer": {"id": "c1"}}]
    assert belongs_to({"order_id": "o1"}, {"id": "c1"}, orders)
    assert not belongs_to({"order_id": "o1"}, {"id": "c2"}, orders)

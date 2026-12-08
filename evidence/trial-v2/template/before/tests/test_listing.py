from datetime import datetime

from services.events.listing import Event, by_venue


def test_by_venue():
    a = Event("e1", "A", "Hall", datetime(2027, 1, 1))
    b = Event("e2", "B", "Park", datetime(2027, 1, 2))
    assert by_venue([a, b], "Park") == [b]

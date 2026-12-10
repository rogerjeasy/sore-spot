from jobs.reindex import reindex
from jobs.venue_sync import sync_venues


def test_reindex_indexes_every_event(transport):
    events = [{"id": f"e{i}", "name": f"Show {i}"} for i in range(250)]
    assert reindex(events) == 250
    sent = [d["id"] for r in transport.to("/events/_bulk") for d in r["body"]["docs"]]
    assert sorted(sent) == sorted(e["id"] for e in events)


def test_venue_sync_indexes_every_venue(transport):
    venues = [{"id": f"v{i}", "name": f"Hall {i}"} for i in range(30)]
    assert sync_venues(venues) == 30

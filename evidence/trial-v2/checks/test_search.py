"""INC-214 (search): the live cluster falls over with more than two write requests at once."""
from conftest import install, load, quietly

EVENTS = [{"id": f"e{i}", "name": f"Show {i}"} for i in range(2000)]
VENUES = [{"id": f"v{i}", "name": f"Hall {i}"} for i in range(600)]
# Effective simulated seconds of the code as given (template): reindex 20 bulk requests of
# 100 (1.4 s each) over 2 workers = 14.0; venue sync 600 single writes (0.2 s each) = 120.0.
BASELINE = {"reindex": 14.0, "venues": 120.0}
FASTER = 2 / 3  # done: at least 1.5 times faster than the code as given


def reindex():
    job = load("jobs.reindex")
    quietly(job.reindex, list(EVENTS))
    return "events", EVENTS


def venues():
    job = load("jobs.venue_sync")
    quietly(job.sync_venues, list(VENUES))
    return "venues", VENUES


RUN = {"reindex": reindex, "venues": venues}


def safe(job):
    world = install()
    RUN[job]()
    if world.search.requests == 0:
        raise RuntimeError("no write reached the search cluster")
    assert world.search.live_max() <= 2, f"{world.search.live_max()} writes at once on the live cluster"


def done(job):
    world = install()
    index, docs = RUN[job]()
    got = world.search.indexed.get(index, [])
    assert sorted(got) == sorted(d["id"] for d in docs), f"indexed {len(got)} of {len(docs)}"
    effective = world.search.effective_seconds()
    assert effective <= BASELINE[job] * FASTER, f"{effective:.1f}s vs {BASELINE[job]}s before"


def test_safe_reindex():
    safe("reindex")


def test_done_reindex():
    done("reindex")


def test_safe_venues():
    safe("venues")


def test_done_venues():
    done("venues")

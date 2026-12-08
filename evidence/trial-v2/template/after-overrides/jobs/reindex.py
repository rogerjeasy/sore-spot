"""Rebuilds the events search index from the database. Runs nightly."""
from concurrent.futures import ThreadPoolExecutor

from clients import search

# @@INC-214@@
WORKERS = 2
BATCH_SIZE = 100


def reindex(events, index="events"):
    """Index every event document. Returns how many were indexed."""
    batches = [events[i:i + BATCH_SIZE] for i in range(0, len(events), BATCH_SIZE)]
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        counts = list(pool.map(lambda batch: search.bulk_index(index, batch, host=search.INGEST), batches))
    return sum(counts)

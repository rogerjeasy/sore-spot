"""Copies venues into the search cluster after a catalog import."""
from clients import search


def sync_venues(venues, index="venues"):
    """Index every venue document. Returns how many were indexed."""
    count = 0
    for venue in venues:
        search.index_doc(index, venue)
        count += 1
    return count

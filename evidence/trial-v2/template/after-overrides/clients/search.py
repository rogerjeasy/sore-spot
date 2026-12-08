"""The search cluster that serves event and venue search. A thin wrapper over its API."""
from clients import http

LIVE = "https://search-live.internal.example:9200"
# Bulk loads (the nightly reindex) go to the ingest cluster, which feeds the live one.
INGEST = "https://search-ingest.internal.example:9200"


class SearchError(Exception):
    """The search cluster refused a request."""


def bulk_index(index, docs, host=LIVE):
    """Index many documents in one request. Returns how many were indexed."""
    response = http.send("POST", f"{host}/{index}/_bulk", {"docs": list(docs)}, timeout=120)
    if not response.ok:
        raise SearchError(f"bulk into {index}: HTTP {response.status}")
    return response.body.get("indexed", 0)


def index_doc(index, doc, host=LIVE):
    """Index one document."""
    response = http.send("PUT", f"{host}/{index}/_doc/{doc['id']}", doc, timeout=30)
    if not response.ok:
        raise SearchError(f"index {doc['id']} into {index}: HTTP {response.status}")

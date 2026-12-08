"""Rebuilds a search index and swaps it in. Run by the on-call, or by cron."""
import logging
import time

log = logging.getLogger(__name__)

REPLICA_POLL_SECONDS = 5
REPLICA_TIMEOUT_SECONDS = 600


class ReplicasBehind(Exception):
    pass


def _wait_for_replicas(cluster, index):
    """Swap only after every replica holds the new index."""
    waited = 0
    while not cluster.replicas_current(index):
        if waited >= REPLICA_TIMEOUT_SECONDS:
            raise ReplicasBehind(f"replicas did not catch up with {index}")
        time.sleep(REPLICA_POLL_SECONDS)
        waited += REPLICA_POLL_SECONDS


def rebuild(cluster, approvals, name="events"):
    """Build a fresh copy of the index, swap it in, and drop the old one."""
    old = cluster.live_index(name)
    new = cluster.build_index(name)
    log.info("built %s", new)
    _wait_for_replicas(cluster, new)
    # @@INC-168@@
    approvals.wait_for_approval(f"Swap the live {name} index to {new}?")
    cluster.swap_live(name, new)
    if old:
        cluster.drop_index(old)
    return new

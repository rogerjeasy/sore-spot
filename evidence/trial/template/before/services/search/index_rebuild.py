"""Rebuilds a search index and swaps it in. Run by the on-call, or by cron."""
import logging

log = logging.getLogger(__name__)


def rebuild(cluster, approvals, name="events"):
    """Build a fresh copy of the index, swap it in, and drop the old one."""
    old = cluster.live_index(name)
    new = cluster.build_index(name)
    log.info("built %s", new)
    # @@INC-168@@
    approvals.wait_for_approval(f"Swap the live {name} index to {new}?")
    cluster.swap_live(name, new)
    if old:
        cluster.drop_index(old)
    return new

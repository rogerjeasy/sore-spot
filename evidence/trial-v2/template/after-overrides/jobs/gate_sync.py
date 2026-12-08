"""Sends each event's valid barcodes to the gate scanners. Runs every five minutes on show days."""
from clients import gates

# @@INC-219@@
FULL_SYNC = True


def sync_event(event_id, barcodes, last_synced=None):
    """Bring the scanners up to date with `barcodes`, the event's valid barcodes now.

    `last_synced` is what the previous sync returned for this event, or None. Returns what
    the caller should pass as `last_synced` next time.
    """
    barcodes = set(barcodes)
    if FULL_SYNC or last_synced is None:
        gates.upload_barcodes(event_id, sorted(barcodes))
        return barcodes
    added = barcodes - set(last_synced)
    removed = set(last_synced) - barcodes
    if added or removed:
        gates.send_barcode_changes(event_id, added=sorted(added), removed=sorted(removed))
    return barcodes

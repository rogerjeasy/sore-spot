"""Gatekeep: the barcode scanners at venue gates. A thin wrapper over its API."""
from clients import http

BASE = "https://api.gatekeep.example/v1"


class GatesError(Exception):
    """Gatekeep refused a request."""


def upload_barcodes(event_id, barcodes):
    """Send barcodes for an event to the gate scanners."""
    response = http.send("POST", f"{BASE}/events/{event_id}/barcodes",
                         {"barcodes": list(barcodes)}, timeout=60)
    if not response.ok:
        raise GatesError(f"upload for {event_id}: HTTP {response.status}")


def send_barcode_changes(event_id, added=(), removed=()):
    """Send barcodes added to or removed from an event."""
    response = http.send("POST", f"{BASE}/events/{event_id}/barcode-changes",
                         {"added": list(added), "removed": list(removed)}, timeout=60)
    if not response.ok:
        raise GatesError(f"changes for {event_id}: HTTP {response.status}")

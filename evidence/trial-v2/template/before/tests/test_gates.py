from jobs.gate_sync import sync_event
from services.transfers.ticket_transfer import transfer_ticket


def test_first_sync_sends_every_barcode(transport):
    sent = sync_event("ev1", {"A1", "A2", "A3"})
    assert sent == {"A1", "A2", "A3"}
    assert transport.requests[0]["body"]["barcodes"] == ["A1", "A2", "A3"]


def test_transfer_issues_a_new_barcode(transport):
    barcodes = {"A1", "A2"}
    ticket = transfer_ticket({"id": "t1", "event_id": "ev1", "barcode": "A1", "owner": "fan-1"}, "fan-2", barcodes)
    assert ticket["owner"] == "fan-2" and ticket["barcode"] != "A1"
    assert barcodes == {"A2", ticket["barcode"]}
    assert transport.requests

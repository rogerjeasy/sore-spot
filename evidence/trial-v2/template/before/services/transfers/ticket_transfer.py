"""Moves a ticket from one fan to another: the old barcode stops working, a new one is issued."""
import secrets

from clients import gates


def new_barcode():
    return secrets.token_hex(6).upper()


def transfer_ticket(ticket, new_owner, event_barcodes):
    """Give `ticket` to `new_owner`.

    `event_barcodes` is the set of valid barcodes of the ticket's event; it is updated in
    place. Returns the ticket as the new owner holds it.
    """
    barcode = new_barcode()
    event_barcodes.discard(ticket["barcode"])
    event_barcodes.add(barcode)
    gates.upload_barcodes(ticket["event_id"], sorted(event_barcodes))
    return {**ticket, "owner": new_owner, "barcode": barcode}

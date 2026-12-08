"""Finds the customer a ticket belongs to."""


def owner_of(ticket, orders):
    for order in orders:
        if ticket["order_id"] == order["id"]:
            return order["customer"]
    return None


def belongs_to(ticket, customer, orders):
    owner = owner_of(ticket, orders)
    return owner is not None and owner["id"] == customer["id"]

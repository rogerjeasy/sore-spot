"""Sends tickets by email."""
from services.email.customer_match import belongs_to


def send_ticket(mailer, ticket, customer, orders):
    if not belongs_to(ticket, customer, orders):
        raise ValueError("ticket does not belong to this customer")
    mailer.send(customer["email"], f"Your ticket {ticket['id']}", ticket["pdf"])


def resend_tickets(mailer, tickets, customer):
    for ticket in tickets:
        mailer.send(customer["email"], f"Your ticket {ticket['id']}", ticket["pdf"])

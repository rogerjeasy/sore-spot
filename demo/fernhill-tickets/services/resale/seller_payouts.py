"""Pays fans who resold a ticket, once the resale has settled."""
import logging

from clients import bank

log = logging.getLogger(__name__)


def pay_seller(sale):
    """Send the seller the price minus our fee. Returns what happened, for the resale ledger."""
    amount = sale["price_cents"] - sale["fee_cents"]
    try:
        transfer = bank.create_transfer(sale["seller_account"], amount, reference=f"resale-{sale['id']}")
    except bank.BankError as error:
        log.error("payout for resale %s failed: %s", sale["id"], error)
        return {"sale": sale["id"], "status": "failed"}
    return {"sale": sale["id"], "status": "paid", "transfer": transfer.get("id")}

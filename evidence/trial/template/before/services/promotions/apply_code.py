"""Applies a promo code to a basket."""

PROMO_CODES = {
    "SPRING10": {"percent_off": 10},
    "FERNHILL5": {"amount_off_cents": 500},
}


class InvalidCode(Exception):
    pass


def apply_code(basket, code, store):
    """Apply a promo code. The store records each code once per basket (unique index)."""
    promo = PROMO_CODES.get(code)
    if promo is None:
        raise InvalidCode(f"{code} is not a valid code")
    store.record_once(basket.id, code)
    if "percent_off" in promo:
        basket.discount_cents = basket.subtotal_cents * promo["percent_off"] // 100
    else:
        basket.discount_cents = promo["amount_off_cents"]
    basket.promo_code = code
    return basket


class PromoStore:
    """In-memory stand-in for the promo_applications table."""

    def __init__(self):
        self.rows = set()

    def record_once(self, basket_id, code):
        if (basket_id, code) in self.rows:
            raise InvalidCode(f"{code} is already applied to this basket")
        self.rows.add((basket_id, code))

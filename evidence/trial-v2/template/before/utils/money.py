"""Money is held in whole cents everywhere."""


def to_cents(amount):
    """'12.50' or 12.5 -> 1250."""
    return int(round(float(amount) * 100))


def add_fee(amount_cents, percent):
    """Add a booking fee, rounded to the nearest cent."""
    return amount_cents + round(amount_cents * percent / 100)

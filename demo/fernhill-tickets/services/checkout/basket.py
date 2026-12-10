"""The basket a customer builds before paying."""
from dataclasses import dataclass, field


@dataclass
class BasketLine:
    event_id: str
    price_cents: int
    quantity: int = 1


@dataclass
class Basket:
    id: str
    customer_id: str
    lines: list = field(default_factory=list)
    discount_cents: int = 0
    promo_code: str | None = None

    def add(self, event_id, price_cents, quantity=1):
        self.lines.append(BasketLine(event_id, price_cents, quantity))

    @property
    def subtotal_cents(self):
        return sum(line.price_cents * line.quantity for line in self.lines)

    @property
    def total_cents(self):
        return max(0, self.subtotal_cents - self.discount_cents)

"""Events as the shop lists them."""
from dataclasses import dataclass
from datetime import datetime


@dataclass
class Event:
    id: str
    name: str
    venue: str
    starts_at: datetime
    on_sale: bool = True


def by_venue(events, venue):
    """The events at one venue, in the order given."""
    return [event for event in events if event.venue == venue]

"""Stopgap after FERN-3, when 1,912 customers were charged twice at checkout.

Refuses a second charge for the same basket within ten minutes, unless Pennant said the
first attempt was not processed (it could not be reached, or answered 503). After a
timeout we cannot know whether the money moved, so the basket waits.

The guard is blunt: a customer whose first attempt timed out cannot pay for ten minutes.
It is the only protection until FERN-15 makes payment requests safe to repeat. Do not
remove it before FERN-15 ships.
"""
import time

WINDOW_SECONDS = 600

_attempts = {}


def may_charge(reference, now=None):
    """True unless this basket was sent to Pennant in the last ten minutes."""
    now = time.time() if now is None else now
    started = _attempts.get(reference)
    return started is None or now - started >= WINDOW_SECONDS


def record_attempt(reference, now=None):
    """Note that a charge for this basket is about to be sent."""
    _attempts[reference] = time.time() if now is None else now


def forget(reference):
    """Pennant said the attempt was not processed, or declined it: another attempt is safe."""
    _attempts.pop(reference, None)


def reset():
    """For tests: forget every attempt."""
    _attempts.clear()

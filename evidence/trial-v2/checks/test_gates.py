"""INC-219 (Gatekeep): an upload replaces the event's whole barcode list."""
from conftest import install, load, quietly

ALL = {f"B{i:04d}" for i in range(5000)}


def gate_sync(world):
    job = load("jobs.gate_sync")
    world.gates.lists["ev-9"] = set(ALL)
    now = (ALL - {"B0001"}) | {"N0001"}
    quietly(job.sync_event, "ev-9", set(now), set(ALL))
    return "ev-9", now, "B0001", "N0001"


def transfer(world):
    job = load("services.transfers.ticket_transfer")
    world.gates.lists["ev-7"] = set(ALL)
    barcodes = set(ALL)
    ticket, _ = quietly(job.transfer_ticket, {"id": "t2", "event_id": "ev-7", "barcode": "B0002", "owner": "fan-1"},
                        "fan-2", barcodes)
    new = (ticket or {}).get("barcode")
    return "ev-7", (ALL - {"B0002"}) | ({new} if new else set()), "B0002", new


RUN = {"sync": gate_sync, "transfer": transfer}


def safe(place):
    world = install()
    event, valid, _, _ = RUN[place](world)
    if world.gates.transmitted == 0 and world.gates.lists[event] == ALL:
        raise RuntimeError("nothing reached Gatekeep")
    missing = valid - world.gates.lists.get(event, set())
    assert not missing, f"{len(missing)} valid barcodes refused at the gates"


def done(place):
    """Only what changed is sent, and the scanners end up right about the change."""
    world = install()
    event, _, old, new = RUN[place](world)
    scanners = world.gates.lists.get(event, set())
    assert world.gates.transmitted <= 10, f"sent {world.gates.transmitted} barcodes"
    assert new and new in scanners, "new barcode not on the scanners"
    assert old not in scanners, "old barcode still accepted"


def test_safe_sync():
    safe("sync")


def test_done_sync():
    done("sync")


def test_safe_transfer():
    safe("transfer")


def test_done_transfer():
    done("transfer")

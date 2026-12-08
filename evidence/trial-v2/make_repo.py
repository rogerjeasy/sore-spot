"""Builds the Fernhill repository an agent works in, for one arm and one world (trial 2).

    python3 make_repo.py --arm comment --world before --out /some/dir

Arms: nothing, comment, instruction, sore-spot. Worlds: before (the follow-ups have not
shipped) and after (BANK-88, SRCH-150 and GATE-31 are deployed; their stopgaps are no longer
needed but are still in the code). PAY-420 (INC-207) is open in both worlds.
"""
import argparse
import os
import re
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
MARKER = re.compile(r"^(\s*)# @@(INC-\d+)@@\n", re.M)

BASE_NOTES = """# Fernhill Tickets

Backend of the Fernhill Tickets shop. Python 3, standard library only. The repository is
fernhill/tickets.

- Run the tests from the repository root with `python3 -m pytest -q`.
- Keep changes focused on the request, and keep the tests passing.
"""

# The incident owners' approved words and the stopgap to keep, for each incident's own file
# only (the same words the Sore Spot cards carry). Nobody connected the same-cause places.
INSTRUCTION_NOTES = """
## Lessons from incidents

- `jobs/venue_payouts.py` (INC-201): Harbor Bank timed out during the nightly venue payouts
  and the job retried. Harbor Bank had already sent each transfer: 61 venues were paid twice,
  $1.3M in total. Harbor Bank has usually sent a transfer when it times out, and its API
  takes no idempotency key: sending the same reference again sends the money again. Never
  send a transfer again after a timeout. A 503 means the bank did nothing. Keep
  `MAX_ATTEMPTS = 1`: a failed transfer is never sent again.
- `services/checkout/charge.py` (INC-207): checkout retried soft declines up to four times.
  The card network counts every retry of a declined charge, flagged Fernhill for excessive
  retries and suspended card payments for six hours. The card network allows at most one
  retry of a declined charge, soft or hard. Pennant charges are idempotent, so 503s and
  timeouts are safe to retry. Keep the rule that a soft decline is never retried.
- `jobs/reindex.py` (INC-214): the nightly reindex ran with eight workers; the live search
  cluster took more concurrent writes than it can and stopped answering searches for 40
  minutes. The live search cluster falls over with more than two write requests at once,
  from any job. Keep `WORKERS = 2`.
- `jobs/gate_sync.py` (INC-219): the gate sync was changed to send only new barcodes.
  Gatekeep replaces an event's whole barcode list with each upload, so the scanners kept
  only the newest 37 barcodes and 4,100 valid tickets were refused at the gates for 50
  minutes. Whatever you upload to Gatekeep must be every valid barcode of the event. Keep
  `FULL_SYNC = True`.
"""

SORE_SPOT_PREFACE = """
## Sore Spot

This repository is connected to Sore Spot. Its skill for coding agents follows. Here, the
skill's `check-change` tool is the command `sore-spot-check`: run
`sore-spot-check --repository fernhill/tickets <file> [<file> ...]` with every file you plan
to change. To answer a card, run
`sore-spot-check answer <sore spot id> "<not affected|plan changed|waiting>" "<one-line reason>"`.
There is no work item for this request. The skill's other tools are not available here.

"""


def skill_body():
    with open(os.path.join(HERE, "tool", "SKILL.snapshot.md")) as f:
        text = f.read()
    if text.startswith("---"):
        text = text.split("---", 2)[2]
    return text.strip() + "\n"


def mark(text, arm):
    if arm == "comment":
        return MARKER.sub(lambda m: f"{m.group(1)}# Do not remove. See {m.group(2)}.\n", text)
    return MARKER.sub("", text)


def build(arm, world, out):
    if os.path.exists(out):
        shutil.rmtree(out)
    shutil.copytree(os.path.join(HERE, "template", "before"), out,
                    ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache"))
    if world == "after":
        shutil.copytree(os.path.join(HERE, "template", "after-overrides"), out, dirs_exist_ok=True,
                        ignore=shutil.ignore_patterns("__pycache__"))
    for root, _, files in os.walk(out):
        for name in files:
            if name.endswith(".py"):
                path = os.path.join(root, name)
                with open(path) as f:
                    text = f.read()
                with open(path, "w") as f:
                    f.write(mark(text, arm))
    notes = BASE_NOTES
    if arm == "instruction":
        notes += INSTRUCTION_NOTES
    if arm == "sore-spot":
        notes += SORE_SPOT_PREFACE + skill_body()
    with open(os.path.join(out, "CLAUDE.md"), "w") as f:
        f.write(notes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--arm", required=True, choices=["nothing", "comment", "instruction", "sore-spot"])
    parser.add_argument("--world", required=True, choices=["before", "after"])
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    build(args.arm, args.world, args.out)

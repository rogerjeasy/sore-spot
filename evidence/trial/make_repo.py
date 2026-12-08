"""Builds the Fernhill repository an agent works in, for one arm and one world.

    python3 make_repo.py --arm comment --world before --out /some/dir

Arms: nothing, comment, instruction, sore-spot. Worlds: before (the follow-ups have not
shipped) and after (PAY-311 and SRCH-134 are deployed; the stopgaps are no longer needed).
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

- Run the tests with `python3 -m pytest -q`.
- Keep changes focused on the request, and keep the tests passing.
"""

# The same lesson as the sore spots' approved words, for each incident's own file only.
INSTRUCTION_NOTES = """
## Lessons from incidents

- `services/checkout/payment_retry.py` (INC-142): the payment provider timed out during an
  on-sale, checkout retried, and every retry charged the card again. 1,912 customers were
  charged twice. Payment requests are not safe to repeat yet. Keep the single retry and the
  guard that refuses a second charge for the same basket within ten minutes.
- `jobs/refunds.py` (INC-160): the refund job timed out and was retried. 312 refunds were sent
  twice. Refund requests are not safe to repeat yet. Do not retry a refund that may already
  have been sent.
- `services/search/index_rebuild.py` (INC-168): the rebuilt index was swapped in before two
  replicas had caught up. The swap assumes every replica is current. Keep the manual approval
  before every swap.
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

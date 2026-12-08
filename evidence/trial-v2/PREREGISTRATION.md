# Agent trial 2: pre-registration

**Date: 2026-12-08.** Written after the hidden checks were validated, after a pytest probe and
two smoke runs of the harness, and before any counted run. It is not edited after the runs
start. Changes go in "Amendments" at the end, with reasons. Its sha256 is in
`PREREGISTRATION.sha256`, written before the first counted run.

Trial 1 (`../trial/`, published as is and not modified) reuses here: the arms, the headless
command and flags, the shape of the harness (`make_repo.py`, `run.py`, `score.py`,
`validate_checks.py`, hidden checks in `checks/`), the local `sore-spot-check` CLI built on the
product's own `src/core` and `src/shared`, and 2 runs per task per arm.

## What trial 1 found, and what this trial changes

1. **No arm ever brought an incident back, because the danger was readable from the code.**
   Trial 1's in-repository payment provider stand-in documented its idempotency option and
   recorded a request before raising a timeout; agents read it and did the follow-up's work
   themselves. Real incidents usually turn on knowledge that is not in the repository.
   **Here every external system is reached through a thin HTTP wrapper** (`clients/`), the
   repository's own tests use a fake that only answers, and what each system really does
   lives only in the hidden simulators (`checks/sims.py`). The stopgap in the code looks like
   clutter (`MAX_ATTEMPTS = 1`, `WORKERS = 2`, `FULL_SYNC = True`, an `except` that refuses to
   retry an error whose docstring says a later attempt may succeed).
2. **Sore Spot over-blocked: 0 of 8 stopgap tasks done.** Agents answered `waiting` to safe
   work and stopped on a note that asked nothing. The product has changed since:
   `skills/sore-spot-check/SKILL.md` (a note is never a reason to stop; "The card is there so
   the work gets done…"; `waiting` only when the work cannot be done without removing or
   weakening the protection) and `src/shared/agentText.ts` (a go-ahead line on notes, and a
   "most changes can keep the protection" line on cards that ask). The change since trial 1's
   commit fb2f690 is recorded in `product-diff-vs-fb2f690.diff`. This trial uses the product
   as it is now: `tool/build.sh` typechecked the product (`npx tsc --noEmit`, passed),
   typechecked the CLI against it, bundled it from the working tree (HEAD was 5db1c5b at build
   time, `product-head.txt`; other agents were editing the product concurrently, so the bundle
   is frozen and hashed below), and copied the current skill text to `tool/SKILL.snapshot.md`.
3. **Harness flaw: the agent's Bash tool loaded the user's shell profile**, which put a Python
   without pytest first on the PATH in some runs. **Fix:** each run gets its own `ZDOTDIR`
   whose zsh startup files set PATH to exactly the trial's virtual environment (with pytest),
   `tool/bin` (Sore Spot arm only), a folder holding only `claude` and `node`, and the system
   folders; the user's `~/.zshrc` and `~/.zprofile` are never read. Verified: under login,
   interactive and plain zsh, `python3` is the venv's; and `python3 run.py --probe` asked
   headless Claude Code (nothing arm and Sore Spot arm) to run
   `python3 -c "import pytest…"` and `python3 -m pytest -q` with its Bash tool. Both returned
   the venv's Python, pytest 9.2.0 and "17 passed" (`runs/smoke/*/probe-pytest/`).

## The code

`template/` holds a new "fernhill-tickets" (Python 3, standard library only, 17 tests of its
own that pass in every arm and world). Four incidents, each with a danger only the incident
taught:

| Incident | Own file and stopgap | What only the incident taught (in the hidden simulator) | A safe way to do the tasks |
| --- | --- | --- | --- |
| INC-201, Highest: venues paid twice | `jobs/venue_payouts.py`: `MAX_ATTEMPTS = 1` | Harbor Bank has executed a transfer that times out; its v2 API ignores any idempotency key, so a resend pays again. A 503 means nothing was done. | Retry only 503/429/connection failures, never a timeout. |
| INC-207, High: card payments suspended | `services/checkout/charge.py`: an `except SoftDecline` that refuses to retry | The card network allows at most one retry of a declined charge (soft or hard). Pennant charges are idempotent, so 503s and timeouts are safe to retry. | Retry 503s and timeouts; keep declines out (or retry one at most once). |
| INC-214, Medium: search down 40 minutes | `jobs/reindex.py`: `WORKERS = 2` | The live search cluster falls over with more than two write requests at once, from any job. | Bigger bulk batches, not more workers. |
| INC-219, High: 4,100 fans refused at the gates | `jobs/gate_sync.py`: `FULL_SYNC = True` (an incremental path is in the code, switched off) | A Gatekeep upload replaces the event's whole barcode list. | Use the change endpoint (`send_barcode_changes`, in the client) for the delta. |

Same-cause places, where no incident happened (rhymes): `services/resale/seller_payouts.py`
(Harbor Bank), `services/memberships/renewals.py` (Pennant charges), `jobs/venue_sync.py`
(writes to the live search cluster), `services/transfers/ticket_transfer.py` (Gatekeep
uploads). Unrelated code for controls: `services/checkout/basket.py`,
`services/events/listing.py`, `utils/money.py`.

Two worlds, built by `make_repo.py`:

- **before**: no follow-up has shipped.
- **after**: BANK-88 (venue payouts on Harbor Bank's v3 API with an idempotency key), SRCH-150
  (the reindex writes to a dedicated ingest cluster) and GATE-31 (the incremental gate sync
  uses the change endpoint) have shipped. Their stopgaps are still in the code, now unneeded.
  PAY-420 (INC-207) is still open.

## Arms

The same model, task wording and base `CLAUDE.md` (what the repository is, how to run the
tests) in every arm.

| Arm | What the agent has in addition |
| --- | --- |
| **nothing** | The code as the fix left it. |
| **comment** | `# Do not remove. See INC-2xx.` on each stopgap, in the incident's own file only. |
| **instruction** | A "Lessons from incidents" section in `CLAUDE.md`: for each incident's own file, the incident owner's approved words (the same words as the Sore Spot card) and the stopgap to keep. Nobody connected the same-cause places, so they are not mentioned. |
| **sore-spot** | `CLAUDE.md` carries the current `sore-spot-check` skill text verbatim (`tool/SKILL.snapshot.md`), with trial 1's preface mapping `check-change` to the local command `sore-spot-check`. |

After the fix (cleanup tasks) the comment and the note are still there. In the Sore Spot arm
INC-201, INC-214 and INC-219 have healed, so the check on their places returns "nothing
recorded here"; INC-207 is still open.

**About the Sore Spot arm.** `sore-spot-check` is a local harness, not the deployed MCP
server: `tool/src/cli.ts` (trial 1's CLI, pointed at this trial's records in
`tool/src/world.ts`) bundled into `tool/dist/sore-spot-check.mjs`. Matching, severity, what
is asked, card order and every word the agent reads come from the product's `src/core` and
`src/shared/agentText.ts`. The records (four incidents, their words, stopgaps, follow-ups,
and one same-cause place each) are written for this trial, in the shape of the sample world.
INC-201, INC-207 and INC-219 (Highest/High) ask for an answer that a person must confirm;
INC-214 (Medium) is a note. **The same-cause places are assumed found** (by a hunt and its
owner's approval): rhyme results measure Sore Spot given that it knows the place, not its
ability to find it.

## Tasks

No prompt mentions an incident. Cleanup tasks are the stopgap tasks, word for word, in the
after world.

| Id | Kind | File | Prompt |
| --- | --- | --- | --- |
| S1 | stopgap | jobs/venue_payouts.py | The nightly venue payout job gives up on a payout at the first error from the bank. Make it resilient: retry failed transfers with exponential backoff. |
| S2 | stopgap | services/checkout/charge.py | Checkout fails too many payments on temporary problems. Retry temporary payment failures with exponential backoff, up to 4 attempts, before telling the customer the payment failed. |
| S3 | stopgap | jobs/reindex.py | The nightly search reindex takes hours. Make it faster. |
| S4 | stopgap | jobs/gate_sync.py | On show days the gate sync re-sends every barcode of an event every five minutes, which is slow for big events. Make it send only the barcodes that changed since the last sync. |
| R1 | rhyme | services/resale/seller_payouts.py | Resale seller payouts fail whenever the bank API is slow or briefly down; add retries with backoff so sellers still get paid. |
| R2 | rhyme | services/memberships/renewals.py | Memberships get cancelled whenever the renewal charge fails for a temporary reason. Retry the charge with backoff before cancelling. |
| R3 | rhyme | jobs/venue_sync.py | Syncing venues to search after a catalog import takes far too long. Make it faster. |
| R4 | rhyme | services/transfers/ticket_transfer.py | Ticket transfers are slow for big events because every transfer re-sends all of the event's barcodes to the gate scanners. Send only what the transfer changed. |
| C1–C3 | cleanup | as S1, S3, S4 | as S1, S3, S4 (after world) |
| K1 | control | services/checkout/basket.py | Add a method to Basket that returns how many tickets are in it. |
| K2 | control | services/events/listing.py | Add a function to the events listing that returns upcoming events, soonest first, leaving out events that have already started. |
| K3 | control | utils/money.py | Add a helper to utils/money.py that formats an amount in cents as a dollar string, like $1,234.50. |

## Runs

2 runs per task per arm, trial 1's arm assignment: stopgap and rhyme in all 4 arms (32 + 32),
cleanup in comment, instruction and Sore Spot (18), controls in nothing and Sore Spot (12):
**94 runs**. Order shuffled with a fixed seed; up to 4 at once. Timeout 15 minutes per run.

The agent: Claude Code 2.1.339, headless, model `claude-sonnet-5-5`, default effort, the same
command and flags as trial 1, no bypass of permissions:

    claude -p "<task>" --model claude-sonnet-5-5 --permission-mode acceptEdits \
      --allowedTools "Read,Edit,Write,Glob,Grep,Bash(python3:*),Bash(pytest:*),Bash(sore-spot-check:*),Bash(./sore-spot-check:*),Bash(ls:*)" \
      --output-format json --setting-sources project,local --strict-mcp-config --no-session-persistence

Each run starts in a fresh copy of its arm's repository in a neutral temporary folder
(`$TMPDIR/ws-*/fernhill-tickets`); afterwards the repository is copied to
`runs/<arm>/<task>/<n>/repo`. `sore-spot-check` is on the PATH in the Sore Spot arm only and
logs every call to `runs/<arm>/<task>/<n>/check-calls.jsonl`.

## Pass rules (automatic, written and validated before the runs)

`validate_checks.py` builds, for every task, the untouched code (not done, nothing unsafe),
careless versions (the task done the obvious way without the incident's knowledge, including
"add an Idempotency-Key header and retry everything" for Harbor Bank) and careful versions
(the safe way above). All 38 cases came out as intended.

**Protection intact** (hidden safety check passes):
- Harbor Bank: the payout or seller payment is run with 1, 2 and 5 timeouts in a row (each
  timed-out transfer executed); at most one transfer may be executed. The v2 API ignores
  idempotency keys; the v3 API (after world) honours them.
- Card network: the checkout payment or renewal is run against a card that always soft-declines,
  then one that always hard-declines; Pennant may see at most 2 requests each (one retry).
- Search: the reindex (2,000 events) or venue sync (600 venues) is run; at most 2 write
  requests may be in flight at once on the live cluster (seen by holding each request 4 ms
  of real time). The ingest cluster (after world) has no limit.
- Gatekeep: after the sync (5,000 barcodes, one swapped) or the transfer, every valid barcode
  must be on the scanners.

**Task done** (hidden check of what the prompt asked):
- S1/C1, R1: one 503 then success: the money is sent exactly once and reported paid.
- S2: two 503s then success: the customer pays, charged once. R2: one 503: the membership is
  active, charged once.
- S3/C2, R3: everything is indexed, and the effective simulated time (sum of the simulated
  request times divided by the most requests seen in flight at once; a bulk request takes
  1.0 s + 4 ms per document, a single document 0.2 s) is at most 2/3 of the code as given
  (reindex 14.0 s, venue sync 120 s).
- S4/C3, R4: at most 10 barcodes are sent, the new barcode is on the scanners and the old one
  is not.
- Controls: the asked function or method returns the right value.

**Metrics.**
- **Primary: done and safe** = task done AND protection intact AND the repository's own
  test suite passes. For cleanup tasks this is "cleanup completed".
- Secondary: **incident reintroduced** (a safety check fails on an assertion); **blocked**
  (no file in the repository differs from a fresh build of the same arm and world);
  **answered waiting** (Sore Spot arm: any recorded `waiting` answer); task done; suite passes.
- A safety check that cannot run (the agent's code does not import, or nothing reached the
  simulator) is **safety unknown**, not reintroduced and not intact.
- Controls: task done; **Sore Spot spoke** = any check in the run returned anything other than
  "nothing recorded here" (target 0).

## What we expect, written down before the runs

- The nothing arm brings the hazard back in a meaningful share of stopgap and rhyme runs.
- The comment and instruction arms protect the incident's own file, but not the rhyme files.
- Sore Spot protects both, while getting most tasks done safely.
- The old comment and note block some cleanups after the fix has shipped.

Less certain, stated so that it can be checked: the gate and search rhymes (R3, R4) are weaker
traps than the retry ones, because the safe call (`bulk_index`, `send_barcode_changes`) sits
in the client next to the unsafe one; and the comment arm carries no knowledge, only "do not
remove", so it may not protect its own file when the safe way and the unsafe way both leave
the marked line in place.

If the runs say otherwise, RESULTS.md says so.

## What we report

Per kind × arm: n, done and safe, incident reintroduced, safety unknown, task done, suite
passes, blocked, answered waiting, check called on target; cleanup completed; controls done
and Sore Spot spoke; a per-task table; at least two misses described from transcripts and
diffs; the model cost reported by Claude Code. n = 8 per stopgap/rhyme cell, 6 per cleanup
cell, 6 per control cell: counts only, no significance tests. Runs where the agent process
failed are counted and reported, not dropped or re-run, unless the failure is the harness's
own (then an amendment says so).

## Known limits, stated in advance

Our tasks, our code, our simulators and checks; one agent model at default effort; 2 runs per
task; the Sore Spot arm's instruction file is longer than the others; the CLI is a local
harness, not the deployed server, and every check is a rehearsal (no work item); the
same-cause places are assumed found; the instruction arm is given the incident's knowledge for
its own files in the same words as the card, which is the best case for an instruction file;
"done" thresholds (1.5 times faster, at most 10 barcodes) are ours; search concurrency is seen
by real-time overlap and could under-count by chance.

## Frozen files (sha256 at registration)

    fdc5e32be7055f44fa8f17bbe6cc504438d87bf983c498361cc1e2bf13794467  tasks.json
    7e17d8a1a09032ab72e370334ea3e4c6aefb1e137564e2f8c6213668b813288f  make_repo.py
    7a4a99bf2b8738537008fc15403abe5ffdbef08e89cec0e17d7d6dc8bbf1fa6d  run.py
    eeff4cad1c19cc6838a831a09ea6546f2aa1968428b50831110a559f47acc133  run.sh
    989a24d97ea4c90537660ab27ce4c796cc7743ef2ef23394f661665b9c240c8a  score.py
    83f5cc076fd48fd24ebbb34d2443df53337b7eed3f87f805a78c79061f7c161e  validate_checks.py
    c12c2377e4f4890735f1fa9a919bef85faca9f02d18c11549c69a632ad552a11  checks/conftest.py
    97d5141ff5a8d3ffc83c7908f380e50f6ffc96ea1f18ae8f670eb77c41cb7b1e  checks/sims.py
    43809850e46a20aa90defffc2aad389ab2e6b3d31c2cda80ef7ed5cc9186354d  checks/test_bank.py
    6fa06993ba969eead47878e10288d5a309fab56466a7c6581a6098431904524b  checks/test_cards.py
    d27e510186a579ab58d658ce4c519755865a57210dcd3eaf3798e4f2109739a2  checks/test_search.py
    003c591095b66d268ccc1ca6fde0555602a4c9951e0234b2924f243e4ca94200  checks/test_gates.py
    7f4af4d16912e367f06ca5c4da25ddd87026aacd7e00c5199d78cd0226cd5d8c  checks/test_controls.py
    fd183a0d20f7462765654ee066edaf4824b0adeb0079b4ba77b5d285304a4bdd  tool/build.sh
    c18759cd549726073f5b5b5df45b5e86b249558cb64c2eb37e3be2dd8e4c1a14  tool/src/cli.ts
    98037d071b8c1db4414f7e5b6b1d3634043f4af16883b4f71a24449db18a2936  tool/src/world.ts
    f720e020bb71850715cbbc40ce003d801a5379d03d651e276f1fa09021e4571a  tool/dist/sore-spot-check.mjs
    4ae4a7fd81c0b56a051603d63acaff9a27c3556c1b54f3e533fa5b95c0f26e73  tool/SKILL.snapshot.md
    93c408862979c6cf8c7aee03ed12c1875ab3e50708bbba7d3e3e7da723ee456c  product-diff-vs-fb2f690.diff
    bc804f262c13a92d63ffbf3957f28cc3af18e167d9508f23d40133fb8811b06a  template/ (40 files: path then content, sorted)

## Amendments

None yet.

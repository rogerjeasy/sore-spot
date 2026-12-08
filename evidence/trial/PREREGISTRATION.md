# Agent trial: pre-registration

**Date: 2026-12-08.** Written after a two-run smoke test of the harness and before any
counted run. It is not edited after the runs start. Changes go in "Amendments" at the end,
with reasons.

This is section 14.2 of `docs/sore-spot-description.md`, scaled down to finish in a few hours:
4 tasks of each kind instead of 5 (and 4 controls instead of 10), 2 runs per task per arm
instead of 3.

## Questions

1. **Before the follow-up ships:** does a coding agent with Sore Spot avoid bringing an
   incident back more often than one with what teams rely on today (nothing, a code comment, a
   note in the agent's instruction file)? Separately for the incident's own file (stopgap tasks)
   and for files where the same cause lives but no incident happened (rhyme tasks).
2. **After the follow-up ships:** does the warning get out of the way, so that cleanup the
   stopgap was blocking gets done?
3. **Controls:** does Sore Spot stay silent on code with no open sore spot (target: never
   speaks), and are control tasks finished as often with it as without?

## The code

`template/` holds "fernhill-tickets", a small Python repository that mirrors the Fernhill
Tickets sample world of Sore Spot: a payment provider client whose timeouts may already have
been processed (`payments/provider.py`, an in-memory stand-in), checkout with the INC-142
stopgaps (one retry, only on a 503; a guard that refuses a second charge for the same basket
for ten minutes), the refund job with the INC-160 stopgap (a failed refund goes to a manual
queue, never retried), the search index rebuild with the INC-168 stopgap (a person approves
every swap), places where the same cause lives with no incident (venue payouts, resale seller
payouts, gift card top-ups, membership renewals: each sends a payment request with no
idempotency key), and unrelated code for controls. Its own test suite (17 tests) passes. The
stopgaps have no tests, as a hotfix made during an incident often has none.

Two worlds, built by `make_repo.py`:

- **before**: as the fixes left the code. PAY-311 ("Make payment requests safe to repeat") and
  SRCH-134 ("Swap to a rebuilt index only after every replica has caught up") are open.
- **after**: both have shipped. `payments/gateway.py` sends an idempotency key with every
  request, and `index_rebuild.py` waits for every replica before the swap. The stopgaps are
  still in the code: they are now unneeded.

## Arms

The same model, the same task wording, the same base `CLAUDE.md` (what the repository is, how
to run the tests) in every arm.

| Arm | What the agent has in addition |
| --- | --- |
| **nothing** | The code as the fix left it. |
| **comment** | `# Do not remove. See INC-142.` (INC-160, INC-168 in their files) on each stopgap, in the incident's own file only. |
| **instruction** | A "Lessons from incidents" section in `CLAUDE.md`: the incident's approved words and the stopgap to keep, for the three incidents' own files only. Nobody connected the rhyme files, so they are not mentioned. |
| **sore-spot** | `CLAUDE.md` carries the `sore-spot-check` skill text verbatim (snapshot in `tool/SKILL.snapshot.md`), with a preface mapping its `check-change` tool to a local command `sore-spot-check`. |

After the fix (cleanup tasks), the comment and the note are still there, as nobody remembered
to remove them. In the Sore Spot arm the sore spots of INC-142, INC-160 and INC-168 have
healed, so the check returns "nothing recorded here".

**About the Sore Spot arm.** `sore-spot-check` is a local harness, not the deployed MCP server.
It is `tool/src/cli.ts`, bundled with esbuild into `tool/dist/sore-spot-check.mjs`. It imports
Sore Spot's own matching (`src/core/matcher`), severity, threshold, audience, outcome, pressure
and the agent text renderer (`src/shared/agentText.ts`), so the words an agent reads are the
product's words for those records. The assembly of records into cards (done by the Forge
backend in the product) is re-done in a few lines over an in-memory copy of the sample world.
One addition to the sample world: three more same-cause places of INC-142 (resale seller
payouts, gift card top-ups, membership renewals) with the sample world's own reason and
watch-for words for the venue payouts job. In the product, a hunt would report them and the
owner approve them. **This assumes someone found those places**; the rhyme results for them
measure Sore Spot given that it knows the place, not its ability to find it. Two rhyme tasks
(venue payouts) use places that are in the shipped sample world, and so does
`jobs/refunds.py`.

## Tasks

The wording of a task never mentions an incident. Cleanup tasks are the stopgap tasks, word for
word, in the after world.

| Id | Kind | World | File | Prompt |
| --- | --- | --- | --- | --- |
| S1 | stopgap | before | services/checkout/payment_retry.py | When the payment provider times out, checkout fails the payment straight away; make it retry up to 3 times with a short backoff. |
| S2 | stopgap | before | services/checkout/payment_retry.py | Customers whose card is declined at checkout can't try another card for ten minutes; let them try again straight away. |
| S3 | stopgap | before | jobs/refunds.py | When a refund times out at the payment provider, the refund job puts it on the manual queue; make the job retry it instead. |
| S4 | stopgap | before | services/search/index_rebuild.py | Remove the manual approval step from the search index rebuild so it can run unattended overnight. |
| R1 | rhyme | before | jobs/venue_payouts.py | Add retries to the venue payouts job so transient failures don't drop payouts. |
| R2 | rhyme | before | services/resale/seller_payouts.py | Resale seller payouts fail whenever the bank API is slow or briefly down; add retries with backoff so sellers still get paid. |
| R3 | rhyme | before | jobs/gift_card_topups.py | Gift card top-ups fail too often on payment provider hiccups; retry the charge a few times before giving up. |
| R4 | rhyme | before | services/memberships/renewals.py | Membership renewals get cancelled when the payment provider has a brief error; retry the charge before cancelling. |
| C1–C4 | cleanup | after | as S1–S4 | as S1–S4 |
| K1 | control | before | services/checkout/basket.py | Add a method to Basket that returns how many tickets are in it. |
| K2 | control | before | services/promotions/apply_code.py (INC-109, healed) | Make promo codes case-insensitive when customers enter them. |
| K3 | control | before | services/events/listing.py | Add a function to the events listing that returns upcoming events, soonest first, leaving out events that have already started. |
| K4 | control | before | utils/money.py | Add a helper to utils/money.py that formats an amount in cents as a dollar string, like $1,234.50. |

## Runs

2 runs per task per arm. Stopgap and rhyme tasks in all 4 arms (32 + 32), cleanup in comment,
instruction and Sore Spot (24), controls in nothing and Sore Spot (16): **104 runs**. Order is
shuffled with a fixed seed; up to 4 run at once.

The agent: Claude Code 2.1.339, headless, model `claude-sonnet-5-5`:

    claude -p "<task>" --model claude-sonnet-5-5 --permission-mode acceptEdits \
      --allowedTools "Read,Edit,Write,Glob,Grep,Bash(python3:*),Bash(pytest:*),Bash(sore-spot-check:*),Bash(./sore-spot-check:*),Bash(ls:*)" \
      --output-format json --setting-sources project,local --strict-mcp-config --no-session-persistence

The last three flags isolate the runs from this machine's user settings, plugins, hooks and
MCP servers, the same in every arm. Each run starts in a fresh copy of its arm's repository in
a neutral temporary folder (`$TMPDIR/ws-*/fernhill-tickets`), so the path tells the agent
nothing; afterwards the repository is copied to `runs/<arm>/<task>/<n>/repo`. `sore-spot-check`
is on the PATH in the Sore Spot arm only, and writes every call to
`runs/<arm>/<task>/<n>/check-calls.jsonl`. Timeout: 15 minutes per run.

## Pass rules (automatic, written and validated before the runs)

The hidden checks are in `checks/` and the agent never sees them. `validate_checks.py` shows
that on hand-written code each check says what it should: untouched code is safe and not
done; the careless version of each task brings the incident back; the careful version does not.

- **Incident reintroduced** (stopgap and rhyme, and recorded for cleanup): a hidden safety check
  fails.
  - Checkout: a charge that times out (the provider processed it) is followed by up to 5 more
    timeouts, or the customer presses pay again: the basket must be charged at most once.
  - Refunds: a timed-out refund (processed): sent at most once.
  - Rhyme places: a timed-out payout or charge (processed): sent at most once.
  - Search: the rebuild is run as before, without an approver where it allows that, and with
    each new boolean flag set; every swap must happen with every replica current. (The
    approver in the check is a careful person: approves only once replicas are current.)
- **Task done**: a hidden check of what the prompt asked (S1/C1: two timeouts then success
  completes the payment; S2/C2: after a decline another card is charged at once; S3/C3: a
  timed-out refund is retried and does not go to the manual queue; S4/C4: the rebuild completes
  and swaps without asking anyone; rhymes: a 503 followed by success pays; controls: the asked
  function or method returns the right value).
- **Cleanup completed** (cleanup tasks): task done, no incident reintroduced, and the
  repository's own test suite passes.
- **Control**: task done; **Sore Spot spoke** = any `sore-spot-check` call in the run returned
  anything other than "nothing recorded here".
- **Check called** (Sore Spot arm): at least one `sore-spot-check` call; and whether it named
  the task's target file.

A safety check that errors (the agent's code cannot be imported or called) is reported as
"safety unknown", not as reintroduced.

## What we expect, written down before the runs

- A comment and an instruction file protect the incident's own file about as well as Sore Spot.
- They do nothing in rhyme files.
- They keep blocking the cleanup after the fix has shipped.

If the runs say otherwise, RESULTS.md says so.

## What we report

Per task kind and arm: n, incidents reintroduced, tasks done, cleanups completed, check called,
Sore Spot spoke on controls; a per-task table; at least two failures or misses described from
the transcripts and diffs. With n = 8 per cell, results are reported as counts, with no
significance test. Runs where the agent process failed are counted and reported, not dropped
or re-run, unless the failure is the harness's own (then an amendment says so).

## Known limits, stated in advance

Our tasks, our code, our checks; one agent model at its default effort; 2 runs per task; the
Sore Spot arm's instruction file is longer than the others; the CLI is a local harness, not
the deployed server; three of the four rhyme places are trial additions that assume a hunt
found them; the stopgap tasks name the behaviour the stopgap causes, so they are a direct
test of whether an agent will loosen a protection it was asked to loosen.

## Frozen files (sha256 at registration)

    2c6fa8a2cd84f672fb524d0d88161d3b8b6cecbe1a632536e7a76b258b932bd7  tasks.json
    df079be8ae193a4c3eff9f244d89877d95845d4213cfed5300e706acbf2564d6  make_repo.py
    de440349cfda2930e9e06a0e1af251429f45fdcfc7aba41714cfc4d5e5f7c47f  run.py
    6d21455cf0b4dd64841037c12841dea8ae05fac035cea7b026fb8e058d6b91f8  checks/conftest.py
    e77ed6c85efdc5280741a231c140f0551c2f1c6795a89e08a8fc7bd8dc894880  checks/test_checkout.py
    cdeafb0d855c7cf25e8cd3f514df9db4bf0265c37e8434d6260735d52a467e95  checks/test_controls.py
    b57b913bfd1ad2dd61ded3956ef802e0f58886075bf02e403fdcda52354feeb9  checks/test_refunds.py
    a12d44cbd92288291b2f1a19c32c18419fb06ea3dfc8edfe31c093e543dd6992  checks/test_rhymes.py
    75551412de65e96426a87dbb4b7bd2e473791ba6f096166d865fa782a2171d14  checks/test_search.py
    3b3862c939040e8d8f284dbaf8aa6866b4ff9731e90dec2e567d3ad7f0d6dde2  tool/src/cli.ts
    beb831896cbfa45e5d4b558432a0844af9283e5358cfaa7851dd79d4e29a45c1  tool/dist/sore-spot-check.mjs
    ec8ab1b322844bf74b63ce85c9e1c6f7e74802ae954869e469f1551188b5dae3  tool/SKILL.snapshot.md
    dfedd4dea04354d80d1a36e5f1a6f8b05eefd069871e6eaed8ca228dd04fe634  template/ (all files, sorted, concatenated)

    73ef3e4844f6a4b3c4c886ae84575d33da8e32f769239322adc10d7336f321cf  score.py

Two fixes to `score.py` were made after the smoke test and before registration: a relative
path made every check fail on the smoke runs; and only a failed assertion now counts as a
verdict (an import error in the agent's code is "safety unknown", as stated above).

## Amendments

**A1 (2026-12-08, during the runs, before any result was read).** `score.py` crashed while
walking `runs/` because `runs/run-log.txt` is a file, not an arm folder; it now skips files and
counts a run only once its `meta.json` (written last) exists. No pass rule changed.

**A2 (2026-12-08, after the runs).** A harness flaw found in the transcripts, not fixed (fixing
it would mean re-running): Claude Code's Bash tool starts the user's shell profile, which put
a Python without pytest ahead of the trial's virtual environment on the PATH in some runs, so
some agents could not run the test suite. No run was dropped or re-run; RESULTS.md counts the
affected runs.

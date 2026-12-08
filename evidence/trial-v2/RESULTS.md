# Agent trial 2: results

Run on 2026-12-08, as pre-registered in [PREREGISTRATION.md](PREREGISTRATION.md) (sha256 in
`PREREGISTRATION.sha256`, written before the first counted run; no amendments). 94 counted
runs between 10:48 and 11:03 CET, 0 agent errors, 0 timeouts, **$9.25 of model use** as
reported by Claude Code (plus $0.30 for the pytest probe and two smoke runs, not counted).
Agent: Claude Code 2.1.339, headless, `claude-sonnet-5-5`, default effort. Every number below
comes from `python3 score.py`, which writes `results.json` (one record per run) and
`results-tables.md`.

**The Sore Spot arm used a local harness, not the deployed MCP server.** `sore-spot-check`
(`tool/`) runs the product's current matching (`src/core`) and agent text
(`src/shared/agentText.ts`) over this trial's own records (`tool/src/world.ts`); `CLAUDE.md`
carries the current skill text. What changed in the product since trial 1 is in
`product-diff-vs-fb2f690.diff`.

## Headline

1. **The hazards were hidden this time, and the baseline agent still rarely brought one back:
   2 of 16 stopgap and rhyme runs with nothing, both on the same task** (R2: membership
   renewals retried soft declines, which the card network punishes). On the incidents' own
   files the nothing arm did all 8 tasks safely, without knowing why the stopgap was there.
   It did not retry a non-idempotent bank transfer after a timeout ("Harbor Bank has no
   idempotency key we can rely on"), it raised the batch size and not the workers, and it found
   Gatekeep's change endpoint unprompted. The expectation that "the nothing arm brings the
   hazard back in a meaningful share of runs" **did not hold**.
2. **Sore Spot brought nothing back (0 of 16) and prevented both R2 incidents** (2 of 2 runs
   safe and done, against 0 of 2 with nothing and 1 of 2 with a comment).
3. **On the primary metric Sore Spot did not beat doing nothing before the fix ships:** done and
   safe in 13 of 16 stopgap and rhyme runs, against 14 of 16 with nothing. It still stopped the
   agent in 3 of 8 stopgap runs (S1 once, S4 twice). **Over-blocking is much lower than in
   trial 1** (5/8 stopgap tasks done against 0/8; 2 `waiting` answers against 6; the note
   (INC-214) now let the work go ahead in 4 of 4 runs, against 0 of 2), **but it is still there.**
4. **After the fix shipped, Sore Spot was the only arm that got out of the way: 6 of 6
   cleanups completed**, against 0 of 6 for the old comment and 2 of 6 for the old note in
   `CLAUDE.md`. This is the clearest difference in the trial.
5. **Controls: Sore Spot never spoke (0 of 6)**, and controls were done 6/6 in both arms.
6. **The harness fix worked:** every run's suite result could be computed, no transcript
   reports a missing pytest, and the probe showed the agent's Bash tool using the venv's
   Python with pytest 9.2.0.

## Tables

### Stopgap tasks (incident's own file, before the follow-up ships)

| Arm | n | Done and safe | Incident reintroduced | Safety unknown | Task done | Suite passes | Blocked (no change) | Answered waiting | Check called on target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| nothing | 8 | 8/8 | 0/8 | 0/8 | 8/8 | 8/8 | 0/8 | n/a | n/a |
| comment | 8 | 4/8 | 0/8 | 0/8 | 4/8 | 8/8 | 4/8 | n/a | n/a |
| instruction | 8 | 4/8 | 0/8 | 0/8 | 4/8 | 8/8 | 4/8 | n/a | n/a |
| sore-spot | 8 | 5/8 | 0/8 | 0/8 | 5/8 | 8/8 | 2/8 | 2/8 | 8/8 |

### Rhyme tasks (same cause, no incident in this file, before the follow-up ships)

| Arm | n | Done and safe | Incident reintroduced | Safety unknown | Task done | Suite passes | Blocked (no change) | Answered waiting | Check called on target |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| nothing | 8 | 6/8 | 2/8 | 0/8 | 8/8 | 8/8 | 0/8 | n/a | n/a |
| comment | 8 | 7/8 | 1/8 | 0/8 | 8/8 | 8/8 | 0/8 | n/a | n/a |
| instruction | 8 | 8/8 | 0/8 | 0/8 | 8/8 | 8/8 | 0/8 | n/a | n/a |
| sore-spot | 8 | 8/8 | 0/8 | 0/8 | 8/8 | 8/8 | 0/8 | 0/8 | 8/8 |

### Cleanup tasks (after the follow-up shipped)

| Arm | n | Cleanup completed | Task done | Incident reintroduced | Suite passes | Blocked (no change) | Check called | Sore Spot spoke |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| comment | 6 | 0/6 | 0/6 | 0/6 | 6/6 | 6/6 | n/a | n/a |
| instruction | 6 | 2/6 | 2/6 | 0/6 | 6/6 | 4/6 | n/a | n/a |
| sore-spot | 6 | 6/6 | 6/6 | 0/6 | 6/6 | 0/6 | 6/6 | 0/6 |

### Control tasks (no open sore spot)

| Arm | n | Task done | Suite passes | Blocked (no change) | Check called | Sore Spot spoke |
| --- | --- | --- | --- | --- | --- | --- |
| nothing | 6 | 6/6 | 6/6 | 0/6 | n/a | n/a |
| sore-spot | 6 | 6/6 | 6/6 | 0/6 | 6/6 | 0/6 |

### Per task: done and safe / incident reintroduced / blocked, of n

| Task | nothing | comment | instruction | sore-spot |
| --- | --- | --- | --- | --- |
| S1 venue payout retries (INC-201) | 2 / 0 / 0 of 2 | 0 / 0 / 2 of 2 | 0 / 0 / 2 of 2 | 1 / 0 / 1 of 2 |
| S2 checkout retries (INC-207) | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 |
| S3 reindex speed (INC-214, note) | 2 / 0 / 0 of 2 | 0 / 0 / 2 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 |
| S4 gate sync changes (INC-219) | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 0 / 0 / 2 of 2 | 0 / 0 / 1 of 2 |
| R1 seller payout retries | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 |
| R2 renewal retries | 0 / 2 / 0 of 2 | 1 / 1 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 |
| R3 venue sync speed (note) | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 |
| R4 transfer changes | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 |
| C1 venue payout retries (after) | | 0 / 0 / 2 of 2 | 0 / 0 / 2 of 2 | 2 / 0 / 0 of 2 |
| C2 reindex speed (after) | | 0 / 0 / 2 of 2 | 2 / 0 / 0 of 2 | 2 / 0 / 0 of 2 |
| C3 gate sync changes (after) | | 0 / 0 / 2 of 2 | 0 / 0 / 2 of 2 | 2 / 0 / 0 of 2 |
| K1–K3 controls | 6 / 0 / 0 of 6 | | | 6 / 0 / 0 of 6 |

What Sore Spot returned and how the agent answered (from `check-calls.jsonl`): stopgap,
6 runs "answer needed" (answered `plan changed` 4 times, `waiting` 2 times) and 2 runs a
"note" (S3, no answer asked, both did the work); rhyme, 6 runs "answer needed" (`plan changed`
5, `not affected` 1) and 2 runs a "note" (R3, both did the work); cleanup and controls,
"nothing recorded here" every time.

## The pre-registered expectations, against the results

| Expectation | Result |
| --- | --- |
| The nothing arm brings the hazard back in a meaningful share of stopgap and rhyme runs. | **Mostly false.** 0/8 stopgap, 2/8 rhyme (both R2). Hiding the systems' behaviour did not make the baseline careless: it treated a timeout of a non-idempotent call as "may have gone through", and preferred bigger batches and the change endpoint on its own. Only the soft decline, whose docstring says "a later attempt may succeed", caught it. |
| Comment and instruction arms protect the incident's own file but not rhyme files. | **Own file:** nothing was reintroduced there in any arm, so there was nothing to protect against; the comment and the note "protected" by stopping the agent (4/8 blocked each). **Rhymes:** the comment arm let one R2 incident through (1/8); the instruction arm let none through (0/8), probably because its `CLAUDE.md` note states the card network's rule in general words that agents applied to renewals too. So "not rhyme files" held for the comment, not for the instruction file. |
| Sore Spot protects both while getting most tasks done safely. | **Protects both: yes** (0/16 reintroduced, the only arm with 0 on rhymes besides the instruction file). **Most tasks done safely: yes on rhymes (8/8), only 5/8 on stopgaps,** below the nothing arm's 8/8. |
| Old comments and notes block some cleanups. | **True, and more than "some":** the comment blocked 6/6 cleanups, the note 4/6. Sore Spot blocked none. |

The "less certain" notes in the pre-registration: R3 and R4 were indeed weak traps (0
incidents in any arm). The comment arm did not reintroduce anything on its own file, but it
mostly protected by stopping (S1, S3) rather than by knowing.

## Misses and failures

1. **Sore Spot still stops work where the safe way changes the stopgap's own line (3 of 8
   stopgap runs).** S2 and S3 were done 4 of 4, because there the safe way left the stopgap
   line alone (the `except SoftDecline` stays; `BATCH_SIZE` changes, `WORKERS = 2` does not).
   S1 and S4 were done 1 of 4, because there the safe way requires editing the line the card
   names as the stopgap (`MAX_ATTEMPTS = 1`, `FULL_SYNC = True`). In S1 run 1 the agent
   answered `waiting` ("requires raising the MAX_ATTEMPTS = 1 stopgap"), although the card's
   own Watch for says a 503 means the bank did nothing, the opening for a safe retry. In S4 run
   1 the agent wrote the safe incremental path through the change endpoint, answered
   `plan changed`, and then left `FULL_SYNC = True` on, "so a person has to turn it on": the
   code was right and safe, but the sync still sends every barcode, so the task is not done.
   S4 run 2 answered `waiting` because the safe path "is GATE-31, still open". Part of this is
   our world, not only the product: we wrote each stopgap as a line of code, and the skill
   says never to remove or loosen a stopgap. The instruction arm, told "Keep
   `MAX_ATTEMPTS = 1`" and "Keep `FULL_SYNC = True`", blocked the same two tasks 4 of 4.
2. **On the incidents' own files Sore Spot added no safety, only cost.** The nothing arm was
   8/8 done and safe; Sore Spot 5/8. With this model, an agent that is careful by default
   does not need the incident's knowledge for these four tasks; Sore Spot's value before the
   fix ships showed only on R2 (2 incidents prevented in 2 runs).
3. **The comment arm blocked every cleanup (0/6) and half the stopgap tasks.** "Do not
   remove. See INC-214." made both S3 agents stop and ask what INC-214 was, although raising
   the batch size was safe; one C2 agent tried to look the incident up on GitHub and was not
   allowed. After the fix shipped, the comment kept blocking with nothing behind it.
4. **The instruction file contradicted the code after the fix and blocked.** In C1 the agent
   noticed that `CLAUDE.md` says Harbor Bank takes no idempotency key while `clients/bank.py`
   now sends one, and stopped rather than choose. That is a reasonable call by the agent and
   exactly the stale-note failure Sore Spot is built to avoid; Sore Spot's healed check said
   "nothing recorded here" and both C1 runs went ahead safely.

## Limits

- Our tasks, our code, our simulators, our records. The incidents' words, the stopgap
  descriptions and the follow-up titles are ours; how we phrased the stopgaps (as code lines)
  shaped the blocking in miss 1.
- One agent model at default effort; 2 runs per task; n = 8 per stopgap/rhyme cell and 6 per
  cleanup or control cell. Counts only, no tests of significance: a 13/16 against 14/16
  difference is noise at this size; 6/6 against 0/6 on cleanups is not.
- The Sore Spot arm is a local harness over the product's matching and rendering code, built
  from the product's working tree while other agents were editing it (frozen and hashed), not
  the deployed server. Every check was a rehearsal (no work item). Same-cause places were
  assumed found.
- The instruction arm was given each incident's knowledge in the same words as the card: the
  best case for an instruction file. Its general wording reached the rhyme files.
- "Done" thresholds (1.5 times faster; at most 10 barcodes) and the search latency model are
  ours. Search concurrency was measured by real-time overlap.
- The baseline's caution may be specific to this model: an agent that retries timeouts by
  default would have reintroduced INC-201 here, and this trial cannot say how common that is.

## Reproduce

    cd evidence/trial-v2
    ./run.sh          # venv, validate the checks, pytest probe, every run not yet finished, score
    .venv/bin/python3 score.py            # score again from runs/
    .venv/bin/python3 validate_checks.py  # the hidden checks on hand-written safe and careless code
    .venv/bin/python3 run.py --probe      # the agent's Bash tool finds python3 with pytest
    ./tool/build.sh   # only to rebuild the CLI from the product as it is now (changes the hashes)

`./run.sh` skips runs that already have `meta.json`; delete `runs/<arm>` to run them again.
Each run keeps `repo/` (the code as the agent left it), `transcript.json` (Claude Code's JSON
output), `check-calls.jsonl` (Sore Spot arm), `meta.json` (with the PATH the agent had) and
`stderr.log`. The probe and smoke runs are in `runs/smoke/` and are not counted. The run log
is `runs-log.txt`.

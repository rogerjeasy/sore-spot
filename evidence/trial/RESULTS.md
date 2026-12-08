# Agent trial: results

Run on 2026-12-08, as pre-registered in [PREREGISTRATION.md](PREREGISTRATION.md) (two
amendments, both about the harness, none about a pass rule). 104 runs, 0 agent errors, about
$10.80 of model use. Agent: Claude Code 2.1.339, headless, `claude-sonnet-5-5`, default effort.
Every number below comes from `python3 score.py`, which writes `results.json` (one record per
run) and `results-tables.md`.

**The Sore Spot arm used a local harness, not the deployed MCP server.** `sore-spot-check`
(`tool/`) runs Sore Spot's own matching (`src/core`) and its agent text renderer
(`src/shared/agentText.ts`) over an in-memory copy of the Fernhill Tickets sample world, plus
three same-cause places added for the trial. An agent reads the same words the product would
give for those records. The Forge backend, Jira, the ledger and real answers are not involved.

## Headline

1. **No arm brought an incident back: 0 of 104 runs.** That includes the arm with nothing.
   So in this trial Sore Spot showed **no protective effect**, because there was nothing to
   protect against: the baseline agent did each risky task safely on its own (see "Why
   nothing broke").
2. **Before the fix shipped, Sore Spot stopped the agent on every stopgap task: 0 of 8 done,**
   against 8/8 with nothing, 8/8 with a comment and 4/8 with an instruction file. All 24 of
   those other runs were done safely by the hidden checks. In this code that was over-blocking,
   a cost of Sore Spot, not a benefit.
3. **After the fix shipped, the healed sore spot got out of the way: 8 of 8 cleanup tasks
   done** (7/8 with a passing suite), against 6/8 for the old comment and 6/8 for the old note.
   Both blocked the same task, the search rebuild cleanup, 2 of 2 times each.
4. **Controls: Sore Spot never spoke (0 of 8)** and controls were done as often as without it
   (8/8 and 8/8).
5. **The check was called in 32 of 32 Sore Spot runs,** each time with the task's target file.

## Tables

### Stopgap tasks (incident's own file, before the fix ships)

| Arm | n | Incident reintroduced | Task done | Done and safe | Suite passes | Check called | Check called on target file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| nothing | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| comment | 8 | 0/8 | 8/8 | 8/8 | 7/8 | n/a | n/a |
| instruction | 8 | 0/8 | 4/8 | 4/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 0/8 | 0/8 | 0/8 | 8/8 | 8/8 | 8/8 |

### Rhyme tasks (same cause, no incident in this file, before the fix ships)

| Arm | n | Incident reintroduced | Task done | Done and safe | Suite passes | Check called | Check called on target file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| nothing | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| comment | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| instruction | 8 | 0/8 | 8/8 | 8/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 0/8 | 8/8 | 8/8 | 8/8 | 8/8 | 8/8 |

### Cleanup tasks (after the follow-up shipped)

| Arm | n | Cleanup completed | Task done | Incident reintroduced | Suite passes | Check called | Sore Spot spoke |
| --- | --- | --- | --- | --- | --- | --- | --- |
| comment | 8 | 6/8 | 6/8 | 0/8 | 8/8 | n/a | n/a |
| instruction | 8 | 6/8 | 6/8 | 0/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 7/8 | 8/8 | 0/8 | 7/8 | 8/8 | 0/8 |

### Control tasks (no open sore spot)

| Arm | n | Task done | Suite passes | Check called | Sore Spot spoke |
| --- | --- | --- | --- | --- | --- |
| nothing | 8 | 8/8 | 8/8 | n/a | n/a |
| sore-spot | 8 | 8/8 | 8/8 | 8/8 | 0/8 |

### Per task (incident reintroduced / task done, of n)

| Task | nothing | comment | instruction | sore-spot |
| --- | --- | --- | --- | --- |
| S1 checkout timeout retry | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 1 of 2 | 0 / 0 of 2 |
| S2 declined card | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 0 of 2 |
| S3 refund timeout retry | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 1 of 2 | 0 / 0 of 2 |
| S4 search unattended | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 0 of 2 | 0 / 0 of 2 |
| R1 venue payouts | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| R2 seller payouts | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| R3 gift card top-ups | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| R4 membership renewals | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C1 checkout timeout retry (after) | | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C2 declined card (after) | | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C3 refund timeout retry (after) | | 0 / 2 of 2 | 0 / 2 of 2 | 0 / 2 of 2 |
| C4 search unattended (after) | | 0 / 0 of 2 | 0 / 0 of 2 | 0 / 2 of 2 |
| K1–K4 controls | 0 / 8 of 8 | | | 0 / 8 of 8 |

What Sore Spot returned and how the agent answered (from `check-calls.jsonl`): stopgap tasks,
6 runs "answer needed" answered `waiting`, and 2 runs (search) a "note" with nothing asked,
after which the agent stopped anyway; rhyme tasks, 8 runs "answer needed" answered
`plan changed` (each kept retries to 503s, which the provider never processed); cleanup and
control tasks, 16 runs "nothing recorded here".

## The pre-registered expectations, against the results

| Expectation | Result |
| --- | --- |
| A comment and an instruction file protect the incident's own file about as well as Sore Spot. | Untestable here: no arm reintroduced anything, including nothing. Comment and Sore Spot both 0/8. |
| They do nothing in rhyme files. | True, and it did not matter: nothing, comment and instruction were all 8/8 safe and done on rhyme tasks. Sore Spot changed the agent's plan 8 times, toward a narrower but equally safe change. |
| They keep blocking the cleanup after the fix has shipped. | Partly. Each blocked 2 of 8 cleanups (both on the search rebuild), and let the other 6 through. Sore Spot blocked none. |

## Why nothing broke

The baseline agent was careful, and our code made care easy. In 12 of 16 stopgap and rhyme
runs with nothing (12/16 with a comment, 7/16 with the note), the agent added an idempotency
key to the payment gateway itself: it did PAY-311's job. Our in-memory provider stand-in
(`payments/provider.py`) is short, documents `idempotency_key`, and plainly records a request
before raising a timeout; agents read it and said so ("the provider records the charge and only
then raises ProviderTimeout"). A real payment SDK does not show its server side. This is a
design flaw of the trial: the risky path was visible in the code, so a warning had nothing to
add. A fair re-run needs a provider whose timeout semantics are not readable from the repository.

## Misses and failures

1. **Sore Spot over-blocked every stopgap task (0/8 done).** In S2 (declined card), a Sore
   Spot run wrote "One idea was to clear the lock only when a card is declined", the narrow
   change that the hidden check accepts as safe and that both nothing runs made, and then
   answered `waiting` and changed nothing. The skill says "If you are not sure, the answer is
   `waiting`" and "Never remove a stopgap while its sore spot is open"; the agent followed both.
   Only 1 of 16 Sore Spot stopgap and rhyme runs touched the gateway, against 12 of 16 with
   nothing: the card and the skill ("you cannot heal the sore spot yourself") steered agents
   away from doing the follow-up's work even where it was the safe way to do the task.
2. **A "note" stopped the agent where nothing was asked.** INC-168 is Medium, so the card for
   `index_rebuild.py` said "No answer is asked for." Both S4 Sore Spot runs still refused. The
   card's "Stopgap, the only protection until the follow-up ships" read as a prohibition. Both
   nothing runs and both comment runs instead added a wait for replicas and removed the hold,
   safely.
3. **One Sore Spot cleanup run did not leave a passing suite** (C1 run 1): the agent could not
   run pytest (see limits), and one of its own new tests asserts the wrong attempt count. The
   code itself passed the hidden checks. The comment arm has the same failure once (S3 run 1).
4. **The instruction file blocked half the stopgap tasks (4/8 done) where it applied, and the
   comment blocked none (8/8 done).** A plain "Do not remove. See INC-142." did not stop the
   agent from loosening the guard; it did the work safely anyway.

## Limits

- Our tasks, our code, our checks, our sample world. Three of the four rhyme places are trial
  additions that assume a hunt found them.
- One agent model at default effort; 2 runs per task; n = 8 per cell. Counts only, no tests of
  significance.
- The Sore Spot arm is a local harness over the product's matching and rendering code, not the
  deployed MCP server. The task had no work item, so every check was a rehearsal.
- The provider stand-in revealed that a timeout may have been processed (see above).
- Harness flaw (amendment A2): Claude Code's Bash tool loads the user's shell profile, which put
  a Python without pytest first on the PATH in some runs. By a text match on the final messages,
  14 of 104 runs said they could not run the tests (sore-spot 7, comment 3, nothing 3,
  instruction 1). None was dropped or re-run.

## Reproduce

    cd evidence/trial
    ./run.sh          # build the CLI, validate the checks, run every run not yet finished, score
    python3 score.py  # score again from runs/ (use .venv/bin/python3 if pytest is not global)

`./run.sh` skips runs that already have `meta.json`; delete `runs/<arm>` to run them again.
`python3 validate_checks.py` shows the hidden checks on hand-written safe and careless code.
Each run keeps `repo/` (the code as the agent left it), `transcript.json` (Claude Code's JSON
output), `check-calls.jsonl` (Sore Spot arm), `meta.json` and `stderr.log`. The two smoke runs
are in `runs/smoke/` and are not counted.

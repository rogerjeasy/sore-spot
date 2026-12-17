# After-close study: does a fix file's extra re-injury risk drop once the follow-up closes?

Run date: 2026-12-17. The design (`DESIGN.md`) was committed (`3e25542`)
**before any after-close outcome was computed**, and its text is unchanged
since. Every number below comes from `out/summary.json`, which
`after_close.py` produces. No number was typed in by hand. Clarifications are
listed under "Deviations from the stated design".

## Why this study

The baseline study (`../replay-baseline/`) showed that, while an incident's
follow-up is open, the files its fix touched are 2.4× as likely as matched
files to be touched by a later incident's fix. Sore Spot warns while the
follow-up is open and stops once it ships. The baseline did not test whether
the extra risk falls when the follow-up closes. This study tests that.

## Question and verdict rule (from `DESIGN.md`)

For incidents whose follow-ups have all closed, compare the re-injury rate per
file-year of fix files against their matched controls (the baseline's primary
controls, same seeds) **while the follow-up was open** (RR_open) and **in the
365 days after the last follow-up closed** (RR_after). The test statistic is
R = RR_after / RR_open (a difference in differences on the log scale), pooled
over both organisations by Mantel-Haenszel, with a cluster bootstrap over
incidents (2,000 replicates). An event is a distinct later incident whose fix
modified the file.

- Supported: R's 95% CI lies below 1.
- Not supported (inconclusive): the CI includes 1.
- Contradicted: the CI lies above 1.

## Headline

> **Not supported.** Relative to matched files, an incident's fix files were
> 3.2× as likely to be hit by a later incident's fix while the follow-up was
> open (95% CI 2.4–4.1) and still 2.8× as likely in the year after it closed
> (2.2–3.5). The ratio of the two is 0.88 (95% CI 0.65–1.22): a fall of about
> 12% at the point estimate, which chance can explain, and the CI also allows a
> rise of 22%.

> **Read plainly: in these data, a sore spot is still sore a year after its
> follow-up closes.** We could not show that the extra risk ends when the
> follow-up is marked done.

Every pooled point estimate, in every variant, is below 1 (0.40 to 0.93).
Only one variant's CI excludes 1: with files busier than 52 changes a year left
out, R = 0.40 (0.19–0.77). That variant does not change the pre-stated verdict,
and it has no placebo to show the fall is due to closing rather than time (see
"Reading the variants").

## Results

### Data

| | Wikimedia | GitLab.com (severity 1-2) |
|---|---|---|
| Incidents A (as in the baseline) | 61 | 166 |
| … every follow-up closed | 42 | 157 |
| … in the primary analysis (an eligible fix file with a control) | 42 | 154 |
| … a follow-up still open (placebo pool) | 19 | 9 |
| Median open period / after period (days, primary) | 204.5 / 365 | 85 / 365 |
| Last day counted | 2026-12-07 | 2026-12-09 |
| Network calls | 0 | 0 |

The script first rebuilt the baseline's primary re-injury table and
reproduced it exactly (Wikimedia 10/162 vs 61/4,050; GitLab.com 119/1,217 vs
1,278/30,350), so the units and controls are the baseline's.

### Re-injury (primary): later incidents' fixes per file-year

Events / file-years (rate per file-year):

| | Open: fix files | Open: controls | After: fix files | After: controls |
|---|---|---|---|---|
| Wikimedia (42 incidents) | 4 / 127 (0.032) | 27 / 3,167 (0.009) | 4 / 116 (0.034) | 10 / 2,904 (0.003) |
| GitLab.com (154 incidents) | 324 / 792 (0.409) | 2,544 / 19,763 (0.129) | 260 / 1,017 (0.256) | 2,332 / 25,367 (0.092) |

| | RR open (95% CI) | RR after (95% CI) | **R = after / open (95% CI)** |
|---|---|---|---|
| Wikimedia | 3.70 (0–10.58) | 10.00 (2.50–50.00) | 2.70 (0.45–unbounded) |
| GitLab.com | 3.18 (2.35–4.06) | 2.78 (2.16–3.49) | 0.88 (0.64–1.21) |
| **Both (Mantel-Haenszel)** | **3.18 (2.35–4.07)** | **2.81 (2.20–3.53)** | **0.88 (0.65–1.22)** |

Both arms' rates fall after the close (GitLab.com fix files 0.41 → 0.26 per
file-year, controls 0.13 → 0.09): fewer later fixes land on any of these files
as time passes. The question is whether the fix files' *excess* falls, and it
falls only a little.

Wikimedia has 4 fix-file events before and 4 after. It carries almost no
information; its R points the other way, with a CI from 0.45 to unbounded
(4.7% of bootstrap replicates had no fix-file event while open or no control
event after the close). The pooled figure is driven by GitLab.com.

These RRs count events per file-year among closed incidents only, so they are
not the baseline's 2.4× (a yes/no outcome over all incidents).

### Sensitivity variants (pre-stated, all reported)

| Variant | Wikimedia R | GitLab.com R | Both: RR open | Both: RR after | **Both: R (95% CI)** |
|---|---|---|---|---|---|
| **Primary** | 2.70 (0.45–∞) | 0.88 (0.64–1.21) | 3.18 (2.35–4.07) | 2.81 (2.20–3.53) | **0.88 (0.65–1.22)** |
| V1 equal windows before and after | 0.83 (0–∞) | 0.68 (0.43–1.03) | 3.35 (2.27–5.01) | 2.28 (1.51–3.31) | 0.68 (0.44–1.03) |
| V2 after period to the as-of date | 1.94 (0.54–∞) | 0.78 (0.57–1.11) | 3.18 (2.35–4.07) | 2.53 (2.02–3.09) | 0.80 (0.59–1.12) |
| V3 files still in the tree at close | 2.53 (0.40–∞) | 0.90 (0.67–1.22) | 3.15 (2.38–3.99) | 2.85 (2.21–3.57) | 0.91 (0.68–1.23) |
| V4 busy files out (> 52 changes a year) | 0.62 (0–2.00) | 0.39 (0.17–0.78) | 5.96 (3.56–9.22) | 2.37 (1.35–3.71) | **0.40 (0.19–0.77)** |
| V5 Wikimedia: Resolved only | 1.80 (0.28–∞) | 0.88 (0.64–1.24) | 3.19 (2.34–4.09) | 2.81 (2.19–3.52) | 0.88 (0.65–1.23) |
| V6 later incident ≥ 7 days after A | 2.70 (0.45–∞) | 0.88 (0.64–1.23) | 3.17 (2.35–4.04) | 2.81 (2.20–3.53) | 0.89 (0.65–1.23) |
| V7 first 30 days after the incident out | 2.50 (0.40–∞) | 0.92 (0.67–1.32) | 3.02 (2.14–3.86) | 2.81 (2.20–3.53) | 0.93 (0.68–1.33) |
| Placebo: still-open incidents, pseudo-close | 0.40 (0–∞) | 1.02 (0.53–∞) | 2.17 (0.83–8.70) | 1.48 (0.66–5.00) | 0.68 (0.28–1.93) |

∞: more than 2.5% of bootstrap replicates had no event in a denominator, so
the bound is unbounded; 0: more than 2.5% had no event in a numerator.

### Reading the variants

- **The direction is consistent, the size is not established.** Every pooled
  R is below 1. Only V4's interval excludes 1. V1 (equal windows) comes close
  (0.68, 0.44–1.03).
- **The fix files that carry the after-close events are a handful of shared,
  very busy files.** Of GitLab.com's 260 fix-file events after the close, 79
  are on `db/structure.sql`, 47 on `releases/gitlab/values/gprd.yaml.gotmpl`,
  36 on `releases/gitlab/values/values.yaml.gotmpl` and 24 on
  `locale/gitlab.pot` (`out/after_close_events.csv`). Nearly every fix touches
  them, before or after any close. With files busier than 52 changes a year
  left out (V4), fix files go from 6.0× their controls while open to 2.4×
  after the close (R 0.40, 0.19–0.77): GitLab.com fix files 0.111 → 0.041
  events per file-year, controls 0.018 → 0.017. This variant is the one that
  looks like the product's claim. Even there the excess after the close stays
  above 1 (2.4×, 1.4–3.7).
- **The fall may be time, not closure.** The change-rate outcome shows that
  fix files cool down with time anyway. In V4, their rate of human changes
  falls more than the controls' (R 0.84, 0.70–1.03). In the placebo, where
  the follow-up never closed, the fix files' change-rate excess falls by the
  pseudo-close too (R 0.58, 0.45–0.83). The re-injury placebo has 27 incidents
  and an interval from 0.28 to 1.93, so it cannot tell closure from time.
  The design said the placebo would be run on the primary units only; there is
  no placebo for V4, and none was added after the fact.
- **Removing the aftershock days** (V7, the first 30 days after the incident)
  moves R towards 1 (0.93). Part of the small primary fall is later incidents
  that come soon after the first.
- **Equal windows (V1) are the cleaner comparison.** The primary pools
  file-years over open periods from days to years, so long-open incidents
  weigh most in the open rate while every after period is 365 days. V1 gives
  each incident the same length before and after the close; its R is 0.68
  (0.44–1.03), a larger fall, but its interval still includes 1.

### Change rate (secondary): human changes per file-year

| Variant | Wikimedia R | GitLab.com R | Both: RR open | Both: RR after | **Both: R (95% CI)** |
|---|---|---|---|---|---|
| **Primary** | 1.73 (1.09–2.32) | 1.03 (0.81–1.27) | 2.23 (1.71–2.92) | 2.38 (1.84–3.02) | **1.06 (0.85–1.30)** |
| V1 equal windows | 1.01 (0.78–1.22) | 1.00 (0.87–1.16) | 2.33 (1.66–3.25) | 2.33 (1.59–3.46) | 1.00 (0.87–1.16) |
| V2 after period to the as-of date | 1.86 (1.06–2.57) | 1.09 (0.77–1.51) | 2.23 (1.71–2.92) | 2.53 (1.86–3.31) | 1.14 (0.82–1.55) |
| V3 files still in the tree at close | 1.58 (1.03–2.18) | 1.02 (0.81–1.25) | 2.30 (1.75–3.03) | 2.42 (1.87–3.11) | 1.05 (0.85–1.28) |
| V4 busy files out | 0.87 (0.66–1.15) | 0.84 (0.68–1.06) | 1.92 (1.51–2.40) | 1.61 (1.43–1.81) | 0.84 (0.70–1.03) |
| V5 Wikimedia: Resolved only | 1.45 (0.94–1.82) | 1.03 (0.82–1.27) | 2.24 (1.72–2.94) | 2.38 (1.84–3.00) | 1.06 (0.85–1.30) |
| V6 (same as primary for this outcome) | 1.73 (1.09–2.32) | 1.03 (0.81–1.27) | 2.23 (1.71–2.92) | 2.38 (1.84–3.02) | 1.06 (0.85–1.30) |
| V7 first 30 days out | 2.03 (1.15–2.92) | 1.03 (0.80–1.28) | 2.23 (1.69–2.92) | 2.38 (1.84–3.02) | 1.07 (0.84–1.32) |
| Placebo | 0.67 (0.60–0.81) | 0.78 (0.60–0.94) | 2.46 (1.18–4.00) | 1.44 (0.69–2.59) | 0.58 (0.45–0.83) |

People go on changing an incident's fix files about 2.3× as often as matched
files, before and after the follow-up closes (R 1.06). Closing the follow-up
does not make the files quieter. Wikimedia's R above 1 is a weighting
effect, not a change: open periods range from days to years, so the open
file-years come mostly from long-open incidents with quieter files, while
every after period is 365 days. With equal windows (V1) Wikimedia's R is
1.01.

## Deviations from the stated design

None changed a rule after outcomes were seen. Clarifications:

1. **Git clones.** The baseline's clones are git-ignored and were present only
   in the checkout where the baseline was run. They were read from there with
   `--git-cache`; nothing was cloned or fetched (0 network calls).
2. **Incidents with no unit.** 3 GitLab.com incidents with every follow-up
   closed have no eligible fix file with a control (as in the baseline), so 154
   of 157 enter the primary analysis. Every incident in the primary analysis
   has after days (none closed on the as-of date).
3. **Placebo offset M.** The median, over all closed incidents A of the
   organisation, of (close day − first window start): 203 days (Wikimedia), 93
   days (GitLab.com). Placebo incidents: 19 and 8 (one GitLab.com incident's
   pseudo-close fell after the as-of date).
4. **Zero-event rule for RR_open and RR_after.** The pre-stated
   unbounded/zero rule for R's interval is also used for RR_open and RR_after.
   Wikimedia's RR_open lower bound is therefore 0. 2 Wikimedia replicates had
   R = 0/0 and were dropped.
5. **V1 for the change-rate outcome.** The equal length D is computed from
   that outcome's open period (each window's first day left out), so it can be
   one day shorter than for re-injury.

## Limits

- **Association, not cause.** Follow-ups close for many reasons, not at
  random. A fall, or the lack of one, after closing does not show what closing
  does.
- **Closure is not deployment.** The close date is when the work item was
  marked done (Wikimedia: Resolved, Declined or Invalid; GitLab.com: closed).
  Sore Spot ends a warning when the fix reaches production, which can be
  earlier or later. V5 keeps only Resolved Wikimedia tasks; it changes nothing.
- **Regression to the mean and time since the incident.** The after period is
  always later than the open period. Fix files are hottest just after the
  incident and cool with time; matched controls over the same days absorb
  calendar trends but not this. The change-rate placebo shows such cooling
  while follow-ups are still open. A fall in R cannot be credited to closing
  without a placebo that separates the two, and ours is too small.
- **Small numbers.** Wikimedia has 8 fix-file events in all, so its estimates
  carry almost no information. GitLab.com events are concentrated in four
  shared files and a few incidents (one incident has 60 open-period events).
  The cluster bootstrap resamples whole incidents, so this is in the
  intervals.
- **Inherited limits** of the baseline and replay studies: only incidents whose
  fix was a linked public change, follow-ups whose close date could not be
  found were already dropped upstream, git first-parent history, no rename
  following, UTC days.

## What this means for the claim

The baseline still stands: while a follow-up is open, an incident's fix files
are hit by later incidents' fixes far more often than matched files. This
study does not show that the risk ends when the follow-up closes. In these
data the excess is about the same a year later. A warning that ends at close
is not backed by this evidence. One finding is suggestive and is not a result:
fix files that are not among the busiest files show a fall (V4).

## Reproduce

```
cd evidence/replay-after-close
python3 -I after_close.py --git-cache <the baseline's cache/git>
```

- Needs what `../replay-baseline/baseline.py` needs (`python3` with `numpy`
  and `requests`, `git` 2.31 or newer) and that study's caches. Without
  `--git-cache` it uses `../replay-baseline/cache/git`, and clones what is
  missing from the same public sources as the baseline.
- About 5 minutes here, mostly reading GitLab's monorepo history.
- Deterministic: the baseline's seeded controls, bootstrap seed 20261217.

Outputs:

- `out/summary.json`: every figure above, per organisation, outcome and
  variant, with event counts, file-years, rates, RRs, R, and bootstrap
  diagnostics; the verdict (`verdict_primary_reinjury`).
- `out/incidents.csv`: one row per closed incident: close day, period lengths,
  units and the primary counts.
- `out/after_close_events.csv`: every fix-file re-injury event after the close
  (primary): file, incident A, later incident B, days after the close.

Paths and public incident ids only; no names.

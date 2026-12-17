# After-close study: does a fix file's extra re-injury risk drop once the follow-up closes?

Pre-registration. Written and committed **before any after-close outcome was
computed**. `after_close.py` and `RESULTS.md` come after this commit. No rule
below is changed after outcomes are seen; any forced change is listed in
`RESULTS.md` under "Deviations".

## Why

The baseline study (`../replay-baseline/RESULTS.md`) found that while an
incident's follow-up is open, the files its fix touched are 2.4× as likely as
matched control files to be touched by a later incident's fix (95% CI
1.8–3.2). Sore Spot warns while the follow-up is open and stops warning once
it closes. That design implies the extra risk falls once the follow-up
closes. The baseline did not test this. This study does.

What was already known before writing this: the baseline's open-window
results, and how many incidents have every follow-up closed (Wikimedia 42 of
61, GitLab.com 157 of 166, counted from the replay studies' `followups.csv`
without looking at any outcome). No after-close outcome, for fix files or
controls, had been computed.

## Hypothesis

Relative to matched control files observed over the same days, the rate at
which an incident's fix files are touched by a later incident's fix (per
file-year) is **lower after the incident's follow-up closed than while it was
open**. In numbers: the ratio of rate ratios R = RR_after / RR_open is below 1.

## Data (reused, nothing new fetched)

- **Incidents A, fix files, the later-incident pool, follow-up windows and
  controls** are rebuilt with `../replay-baseline/baseline.py`'s own functions
  (`build_org`, `sample_org`), which call `../replay-reinjury/reinjury.py` on
  the replay studies' caches and read the git clones in
  `../replay-baseline/cache/git/`. The controls are therefore the baseline's
  primary controls, drawn with the same seeds (1–5, k = 5 per fix file, same
  repository, same prior-year activity bucket, same top-level directory, with
  the baseline's widening rules). No new fetch is planned. If a cache is
  missing, only the same public sources the existing scripts use are fetched.
- **Units.** Eligible fix files (existed in the branch tree before the
  incident day) that have at least one primary control, as in the baseline's
  primary analysis, and their control draws (all five seeds pooled).
- **As-of date.** The later-incident pool runs to 2026-12-08 (Wikimedia) and
  2026-12-10 (GitLab.com). The last day counted is the day before that date.

## Periods

All days are UTC days, as in the baseline.

- **Closed incident.** Every one of the incident's follow-ups in the replay
  study's `followups.csv` has `still_open = False`. Its close day C is the
  latest `window_end` among them (the day the last follow-up closed).
- **Open period O.** The union of the incident's follow-up windows
  [window_start, window_end], inclusive, exactly as in the baseline. Its length
  is the number of distinct days in it.
- **After period P.** Days C+1 to min(C+365, as-of − 1), inclusive. An
  incident closed too late to have any after day contributes to the open
  period only.
- **Follow-ups still open** at the as-of date: the incident has no close day
  and is left out of the primary analysis. These incidents are used only in
  the placebo check below.
- **Follow-ups closed without a known date** were already dropped by the
  replay studies (their `followups.csv` has no such rows: the Wikimedia study
  drops "closed but close date not found", the GitLab study "closed but no
  close date"). They cannot be included. If one of an incident's follow-ups was
  dropped that way, the incident's close day comes from the others; this is a
  limit, reported, not corrected.

## Metric

For a file unit u (a fix file or a control draw) of incident A, and a period
X ⊆ days:

- **Re-injury events (primary outcome)** e(u, X) = number of distinct later
  incidents B in the re-injury pool (usable: has fix changes, not skipped)
  with B ≠ A, day(B) > day(A), day(B) ∈ X, and a fix change of B that is not
  one of A's fix changes and that modified the file (same repository key).
  This is the baseline's re-injury rule, counted rather than flagged.
- **Exposure** t(u, X) = |X| / 365.25 file-years.
- **Rate** in an arm (fix or control) and period = Σ e / Σ t over the arm's
  units.
- RR_open = rate(fix, O) / rate(control, O); RR_after = rate(fix, P) /
  rate(control, P).
- **R = RR_after / RR_open**, the ratio of rate ratios (log R is a difference
  in differences on the log scale). Same incidents and same units in both
  periods.

**Secondary outcome: change rate.** The same R with e(u, X) = the number of
human (non-bot) first-parent changes to the file on days in X, using the
baseline's bot rule. For this outcome each follow-up window's first day is
left out of O (it can hold the fix itself), as in the baseline's exposure rule.

## Primary comparison and statistics

- **Primary figure:** R pooled over both organisations, with its 95% CI.
  Pooling: a Mantel-Haenszel rate ratio stratified by organisation in each
  period, RR_MH = Σ_k (a_k T0_k / T_k) / Σ_k (b_k T1_k / T_k) (a, T1: fix
  events and file-years; b, T0: control events and file-years; T = T1 + T0),
  and R_pooled = RR_MH(P) / RR_MH(O).
- Also reported: R for each organisation; RR_open and RR_after; the four raw
  rates per file-year (fix/control × open/after) with event counts and
  file-years, so that a fall in both arms is visible.
- **95% CI:** cluster bootstrap over incidents, resampling incidents within
  each organisation, 2,000 replicates, seed 20261217, percentile interval.
  A replicate in which R is 0/0 is dropped and the number dropped is reported.
  If more than 2.5% of replicates give R = ∞ (no fix-file open event or no
  control after event), the upper bound is reported as unbounded; if more than
  2.5% give R = 0, the lower bound is 0.
- **Check before the analysis:** the script first recomputes the baseline's
  primary re-injury table (all incidents, binary outcome) and must reproduce
  its counts (Wikimedia 10/162 vs 61/4,050; GitLab.com 119/1,217 vs
  1,278/30,350). If it does not, the run stops.

## Sensitivity variants (all reported, whatever they show)

- **V1 equal windows.** For each closed incident, D = min(365, |O|, number of
  after days available). Before window = the last D days of O; after window =
  C+1 … C+D. Both periods have the same length per incident.
- **V2 longer after period.** P runs from C+1 to as-of − 1, without the 365-day
  cap.
- **V3 files alive at close.** Units whose file is no longer in the branch
  tree at the end of day C are dropped from both periods (fix files and
  controls alike). This answers "fix files were deleted or moved after the
  incident, so nothing could touch them".
- **V4 busy files out.** The baseline's S1: fix files with more than 52
  prior-year changes, and their controls, are dropped.
- **V5 Resolved only (Wikimedia).** Only Wikimedia incidents whose follow-ups
  all closed as Resolved (not Declined or Invalid). GitLab.com unchanged (no
  resolution is recorded).
- **V6 later incident at least 7 days after A.** The baseline's S5.
- **V7 aftershock days out.** Days within 30 days of A's incident day are left
  out of O. Incidents with no open day left contribute to P only.
- **Placebo (attribution check).** Incidents with a follow-up still open get a
  pseudo-close day C' = first window_start + M, where M is the median, over
  closed incidents of the same organisation, of (C − first window_start) days.
  Incidents with C' ≥ as-of − 1 are left out. O is the part of their open
  period up to C'; P is C'+1 … min(C'+365, as-of − 1). The follow-up is still
  open in P, so any fall here is due to time since the incident, not to
  closing.

The secondary outcome (change rate) is computed for the primary analysis and
every variant.

## What counts as support

Decided now, on the pooled primary R for re-injury:

- **Supported:** R < 1 and the 95% CI's upper bound is below 1.
- **Not supported, inconclusive:** the CI includes 1 (whatever the point
  estimate).
- **Contradicted:** the CI's lower bound is above 1 (the extra risk grows
  after close).

Attribution: if the primary result is "supported" but the placebo's pooled R
also has an upper bound below 1, RESULTS.md will say the fall is also seen
while follow-ups stay open, and so cannot be credited to closing.

Per-organisation results and the variants are reported but do not change the
verdict. If they disagree with the primary result, that is reported. A
small number of Wikimedia events is expected (the baseline had 10 fix-file
events in the open period), so its interval will be wide.

## Limits stated in advance

- Association only. Closing a follow-up is not randomised.
- A follow-up's close date measures when the work item was marked done
  (Wikimedia: Resolved, Declined or Invalid; GitLab.com: closed), not when the
  fix reached production, which is what Sore Spot uses to end a warning.
- Regression to the mean and time since incident: the after period is always
  later than the open period. Incidents may cluster in time on the same
  files. Matched controls over the same days absorb calendar trends, but not a
  fall that belongs to the fix files' own history. V7 and the placebo address
  this in part.
- Small numbers, especially at Wikimedia.

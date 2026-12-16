# Baseline study: are an incident's fix files more at risk than comparable files?

Run date: 2026-12-16. The design section below was committed (`7aeda14`)
**before any outcome was computed**, and its text is unchanged since; the
results were added afterwards. Every number in the results comes from
`out/summary.json`, which `baseline.py` produces. No number was typed in by
hand. Forced or clarifying changes to the design are listed under
"Deviations from the stated design".

## Why this study

The replay studies (`../replay/`, `../replay-gitlab/`) and the re-injury study
(`../replay-reinjury/`) report that the files an incident's fix changed were:

- changed again while a follow-up was open in 86.5% (Wikimedia) and 81.6%
  (GitLab.com) of follow-ups (exposure), and
- changed by a *later incident's* fix while a follow-up was open for 9 of 61
  and 48 of 166 incidents (re-injury).

Neither has a baseline. Busy files change anyway, so a share on its own says
little. This study compares the fix files with **matched control files from the
same repository, of similar prior activity, observed over exactly the same open
window**, and reports a relative risk.

## Question

- **Primary.** Are files an incident's fix touched more likely than comparable
  files to be touched by a **later incident's fix** (re-injury) while the
  incident's follow-up is open?
- **Secondary.** The same comparison for **any human change** (exposure).

## Design (pre-stated)

Everything below is decided before looking at any control outcome. The earlier
studies' fix-file outcomes (86.5% / 81.6% exposure, 9/61 and 48/166 re-injury)
were already known; control-file outcomes were not.

1. **Incidents and fix files.** The incidents A are the ones the replay studies
   studied (61 Wikimedia, 166 GitLab.com severity 1-2). Their fix footprints
   F_i (repository, path) are rebuilt with `../replay-reinjury/reinjury.py`'s
   own code, and their follow-up windows are read unchanged from the replay
   studies' `out/followups.csv`. The open window W_i is the union of the
   incident's follow-up windows [window_start, window_end] (UTC days).
2. **Repository history.** For each repository with a fix file, a public
   partial clone (`git clone --bare --filter=blob:none --shallow-since=…
   --single-branch`; Wikimedia from `gerrit.wikimedia.org/r/<project>` on the
   branch the replay study used, GitLab from `gitlab.com/<path>` on the default
   branch; history from 2017-12-01 for Wikimedia and 2019-12-01 for GitLab, at
   least 12 months before the first incident). The history is read with
   `git log --first-parent --diff-merges=first-parent --no-renames --name-only`.
   One first-parent commit is one change landing on the branch (a merged
   change or MR, or a direct push), dated by its committer date (UTC day).
   Shallow-boundary commits are ignored. The author of a change is the
   author of the merge's second parent for a merge commit, otherwise the
   commit's author. A change is a bot change if that author's name or e-mail
   matches either replay study's bot rule. Files in repositories that cannot be
   cloned publicly are dropped, and the coverage is reported.
3. **Eligible fix files.** A fix file is eligible if it existed in the branch's
   tree at the last first-parent commit before the incident day (00:00 UTC).
   Files the fix created have no prior history to match on, so they are left
   out of the primary analysis (sensitivity S4 puts them back).
4. **Prior activity.** a(f, i) = number of first-parent changes (all authors)
   that touched file f in the 365 days before incident i's day. Buckets (log2):
   0, 1, 2-3, 4-7, 8-15, 16-31, 32-63, 64-127, 128+.
5. **Controls.** For each eligible fix file, k = 5 control files are drawn,
   without replacement within the incident, from files that existed in the same
   repository's tree on the same day and are **not** in F_i. Matching cell:
   same repository + same activity bucket + same top-level directory (first
   path component; files at the root form one group). If the cell has fewer
   free candidates than needed, it widens to same repository + same bucket,
   then to the nearest files by |log2(1 + a)| in the same repository (ties at
   random). The match level used is reported. Sampling is repeated with seeds
   1 to 5.
6. **Outcomes**, for any file (fix or control), in incident i's window W_i:
   - **Re-injury (primary):** some later incident B in the re-injury study's
     pool (B's day later than A's day; B's day inside one of A's follow-up
     windows, inclusive) has a fix change that is not one of A's fix changes
     and that modified the file. This is the re-injury study's rule, applied
     file by file.
   - **Exposure (secondary):** some human (non-bot) first-parent change with
     day d such that window_start < d ≤ window_end for one of A's follow-up
     windows. The window's first day is left out because it can hold the fix
     itself.
   Fix files and controls of the same incident share the same window, so
   window length cannot explain a difference.
7. **Estimates.**
   - *File level:* risk in fix files = files with the event / eligible fix
     files; risk in controls = controls with the event / controls (all 5 seeds
     pooled). Relative risk RR = ratio.
   - *Incident level:* share of incidents with at least one eligible fix file
     with the event, against the share of incidents whose *control footprint*
     (the j-th control of each fix file, j = 1..5, each seed) has at least one
     control with the event, averaged over the 25 control footprints. The
     control footprint has the same size as the eligible fix footprint.
   - *95% CI:* cluster bootstrap over incidents (2,000 replicates, seed
     20261216, percentile interval). If more than 2.5% of replicates have no
     control event, the upper bound is reported as unbounded.
   - *Both organisations together:* Mantel-Haenszel relative risk stratified
     by organisation, bootstrapped by resampling incidents within each
     organisation.
   - Per-seed relative risks are reported to show the sampling does not drive
     the result.
8. **Sensitivity analyses (all reported, whatever they show).**
   - **S1 busy files out:** fix files with a(f, i) > 52 (more than one change a
     week over the prior year) and their controls are dropped.
   - **S2 recently touched controls:** controls must also have been changed by
     some first-parent change in [incident day, incident day + 14 days], the
     period in which the fix landed. This answers "a file that was just
     changed is likely to change again". Same matching and widening rules
     inside that smaller pool.
   - **S3 same file type:** the matching cell also requires the same file
     extension.
   - **S4 new files in:** fix files the fix created are included, matched as
     bucket 0.
   - **S5 B at least 7 days after A** (re-injury only), as in the re-injury
     study.
9. **What will be quoted.** The headline is the file-level re-injury RR for
   each organisation and the Mantel-Haenszel RR of both, with 95% CIs, and the
   same for exposure. If an RR is near 1 or its CI includes 1, that is what is
   reported. No outcome, window, matching rule or threshold is changed after
   seeing results; any forced change (for example a repository that cannot be
   cloned) is listed under "Deviations".

## Headline

> **Files an incident's fix touched were 2.4× as likely as matched files of
> similar activity in the same repository to be touched by a later incident's
> fix while the incident's follow-up was still open (95% CI 1.8–3.2; Wikimedia
> 4.1×, GitLab.com 2.3×).**

> **"Changed again while the follow-up was open" (the replay studies' 86.5% /
> 81.6%) is only 1.3× the rate of matched files, and about 1× the rate of files
> that were also changed in the fortnight the fix landed. Busy, recently
> changed code changes anyway; what sets an incident's fix files apart is that
> the next incidents land on them.**

## Results

### Data

| | Wikimedia | GitLab.com (severity 1-2) |
|---|---|---|
| Incidents A (as in the replay and re-injury studies) | 61 | 166 |
| Repositories with a fix file / cloned | 16 / 16 | 47 / 47 |
| Fix-file instances (incident × file) | 165 | 1,505 |
| … that existed before the incident (eligible, primary) | 162 (61 incidents) | 1,230 (163 incidents) |
| … with at least one control drawn (primary) | 162 | 1,217 |
| Controls (5 per fix file × 5 seeds) | 4,050 | 30,350 |
| Prior-year changes, fix files: median / mean | 8 / 52.0 | 5 / 57.0 |
| Prior-year changes, controls: median / mean | 8 / 18.6 | 4 / 32.6 |
| Controls matched in the same bucket and top-level directory / same bucket / nearest activity | 78% / 11% / 11% | 83% / 11% / 6% |
| Eligible fix files busier than 52 changes a year | 18 | 163 |

Medians match; means do not, because the top activity bucket (128+ changes a
year) is open-ended and a few fix files (for example `db/structure.sql`, about
650 to 1,230 changes a year, and `InitialiseSettings.php`, about 950) have no
equally busy files to match. S1 drops all files busier than 52 changes a year.

### Re-injury (primary): touched by a later incident's fix while the follow-up was open

| Variant | Wikimedia: fix files vs controls | RR (95% CI) | GitLab.com: fix files vs controls | RR (95% CI) | Both (Mantel-Haenszel) |
|---|---|---|---|---|---|
| **Primary, file level** | **10/162 (6.2%) vs 61/4,050 (1.5%)** | **4.10 (1.98–7.14)** | **119/1,217 (9.8%) vs 1,278/30,350 (4.2%)** | **2.32 (1.73–3.19)** | **2.40 (1.83–3.24)** |
| Incident level (any fix file vs a same-size control footprint) | 9/61 (14.8%) vs 2.44/61 (4.0%) | 3.69 (1.89–6.00) | 48/163 (29.4%) vs 32.32/163 (19.8%) | 1.49 (1.24–1.81) | 1.64 (1.35–2.00) |
| S1 busy files out (> 52 changes a year) | 6/144 vs 42/3,600 | 3.57 (0.93–8.33) | 51/1,054 vs 314/26,290 | 4.05 (2.32–6.81) | 4.00 (2.39–6.46) |
| S1, incident level | 5/54 vs 1.68/54 | 2.98 (0.89–6.25) | 20/151 vs 10.28/151 | 1.95 (1.33–2.78) | 2.09 (1.42–2.91) |
| S2 controls also changed in the fortnight of the fix | 10/159 vs 67/3,915 | 3.68 (1.67–6.57) | 111/1,135 vs 1,336/28,100 | 2.06 (1.49–2.85) | 2.14 (1.59–2.92) |
| S3 same file extension | 10/162 vs 73/4,050 | 3.43 (1.54–6.25) | 119/1,217 vs 1,302/30,350 | 2.28 (1.72–3.11) | 2.34 (1.79–3.14) |
| S4 files the fix created included | 10/165 vs 61/4,125 | 4.10 (1.98–7.14) | 136/1,492 vs 1,296/37,225 | 2.62 (1.81–3.87) | 2.69 (1.90–3.88) |
| S5 later incident at least 7 days after | 10/162 vs 61/4,050 | 4.10 (1.98–7.14) | 118/1,217 vs 1,273/30,350 | 2.31 (1.72–3.16) | 2.39 (1.82–3.23) |

Per-seed file-level RRs (primary): Wikimedia 4.55, 3.57, 5.00, 4.55, 3.33;
GitLab 2.29, 2.33, 2.36, 2.35, 2.29. The result does not hinge on one draw.

Every variant points the same way. The only interval that includes 1 is
Wikimedia without busy files (6 events in 144 files): too few events to
exclude chance there, although the point estimate (3.6×) is close to the
primary one. Dropping busy files *raises* GitLab's RR to 4.05 and the pooled
RR to 4.00, so the effect is not an artefact of a few very busy shared files.

### Exposure (secondary): changed by any human change while the follow-up was open

| Variant | Wikimedia: fix files vs controls | RR (95% CI) | GitLab.com: fix files vs controls | RR (95% CI) | Both (MH) |
|---|---|---|---|---|---|
| **Primary, file level** | **136/162 (84.0%) vs 2,645/4,050 (65.3%)** | **1.29 (1.16–1.44)** | **822/1,217 (67.5%) vs 15,639/30,350 (51.5%)** | **1.31 (1.22–1.42)** | **1.31 (1.23–1.40)** |
| Incident level | 56/61 vs 49.96/61 | 1.12 (1.04–1.22) | 139/163 vs 127.76/163 | 1.09 (1.04–1.14) | 1.10 (1.06–1.14) |
| S1 busy files out | 118/144 vs 2,298/3,600 | 1.28 (1.16–1.44) | 671/1,054 vs 12,168/26,290 | 1.38 (1.27–1.52) | 1.36 (1.27–1.48) |
| S2 controls also changed in the fortnight of the fix | 133/159 vs 3,348/3,915 | 0.98 (0.88–1.09) | 763/1,135 vs 20,293/28,100 | 0.93 (0.86–1.00) | 0.94 (0.87–1.00) |
| S3 same file extension | 136/162 vs 2,746/4,050 | 1.24 (1.13–1.38) | 822/1,217 vs 15,517/30,350 | 1.32 (1.23–1.43) | 1.31 (1.23–1.40) |
| S4 files the fix created included | 137/165 vs 2,649/4,125 | 1.29 (1.16–1.46) | 948/1,492 vs 17,305/37,225 | 1.37 (1.26–1.50) | 1.36 (1.26–1.47) |

Read plainly: an incident's fix files are changed again while the follow-up is
open somewhat more often than files of the same prior activity (1.3×), but
**no more often than other files that were changed at the same time as the
fix** (S2, 0.94×). The replay studies' exposure figures (86.5% / 81.6%) are
real, but on their own they are mostly "recently changed code keeps
changing". Re-injury does not behave like that: against the same recently
changed controls it stays at 2.1× (S2 above).

### Which fix files carry the re-injury events

- **Wikimedia:** 10 events on 7 distinct files, all in `operations/*`
  configuration repositories: `hieradata/common/service.yaml`,
  `operations/dns` `admin_state` and `wmf-config/InitialiseSettings.php` (2
  incidents each), and four Varnish/puppet-merge files in `operations/puppet`
  (1 each). No incident has more than 2 events.
- **GitLab.com:** 119 events on 71 distinct files. The most frequent are
  `db/structure.sql` (12 incidents), the production Kubernetes values file
  `releases/gitlab/values/gprd.yaml.gotmpl` (6), `Gemfile.lock` and
  `locale/gitlab.pot` (5 each). The busiest incident contributes 14 events.
  The cluster bootstrap resamples whole incidents, so this concentration is in
  the intervals.

(Full list in `out/summary.json`, `reinjured_eligible_fix_files`.)

## Deviations from the stated design

None changed a rule after outcomes were seen. Clarifications and forced
details:

1. **Gerrit ignores `--filter=blob:none`** ("filtering not recognized by
   server"), so the Wikimedia clones include file contents. Only file names
   and dates are used, so this changes nothing but disk use.
2. **Fix files with no control** are left out of both arms. This happens only
   when a repository has too few other files (13 GitLab fix files in the
   primary analysis), or, in S2, when nothing else was changed in the fix's
   fortnight (Wikimedia 3 and GitLab 95 eligible fix files get no control in S2;
   some others get fewer than 5).
3. **S3 widening order:** same bucket + top-level directory + extension, then
   same bucket + extension, then same bucket, then nearest activity.
4. **Bot rule:** one rule for both organisations, the union of the two replay
   studies' rules, applied to the author's name, e-mail and e-mail local part.
   For a merge commit the author is the merged branch's head commit's author,
   because Gerrit's merge commits are authored by the gating bot.
5. **Incident level, control arm:** the control footprint is "the j-th
   control of each fix file" for j = 1..5 and each of the 5 seeds, 25
   footprints in all; the control share is their mean, so the control column
   shows fractional counts (for example 2.44 of 61).

## Limits

- **Association, not cause.** A fix file being hit by a later incident's fix
  more often than matched files says those files are sore spots. It does not
  show that finishing the follow-up sooner would have prevented the later
  incident, nor that the extra risk is caused by the follow-up being open. We
  did not compare the same files before and after their follow-up closed.
- **Matching is on observable activity only.** Controls share the repository,
  prior-year activity bucket and (mostly) the top-level directory. Files can
  still differ in ways that matter (ownership, criticality, how often
  incidents are fixed by editing config). S2 and S3 tighten the match; the
  re-injury RR stays between 2.1 and 2.4 pooled.
- **Open-ended top bucket.** A few very busy fix files have no equally busy
  controls (means 52 vs 19 and 57 vs 33 prior-year changes). S1 removes all
  files above 52 changes a year and the pooled RR rises to 4.0.
- **Small numbers at Wikimedia.** 10 events. Its interval is wide (2.0–7.1)
  and, without busy files, includes 1.
- **Linking limits carry over** from the replay and re-injury studies: only
  incidents whose fix was a linked public code change take part, "fix" is the
  linked change merged within 14 days, and GitLab severity 3-4 incidents are
  not in the pool. They apply to fix files and controls alike.
- **Git history, not review-system history.** Changes are first-parent commits
  on the branch, counted from the clone; this differs slightly from the replay
  studies' Gerrit/GitLab API counts. The same rule applies to both arms.
  Renames are not followed (both arms).
- **Day resolution and shared windows.** Windows are UTC days, and exposure
  ignores each window's first day (it can hold the fix). Both arms share each
  incident's windows, so window length cannot explain a difference.

## Reproduce

```
cd evidence/replay-baseline
python3 -I baseline.py
```

- Requires `python3` with `requests` (imported by the replay scripts),
  `numpy` and `git` 2.31 or newer (`--diff-merges=first-parent`).
- Reads the replay and re-injury studies' outputs and caches through
  `../replay-reinjury/reinjury.py`'s own code (0 network calls when the caches
  are present; `network_calls_replay_caches` in `out/summary.json`). When run
  from a git worktree it also looks in the main checkout's `evidence/` for the
  git-ignored caches.
- The first run makes a partial clone of the 63 repositories into
  `cache/git/` (git-ignored, about 2.5 GB, under 10 minutes here). A re-run
  reuses them. The analysis takes about 7 minutes, mostly GitLab's monorepo.
- `--org wikimedia` or `--org gitlab` runs one organisation.
- Results are deterministic: seeded sampling and bootstrap; two full runs gave
  identical `results`.
- History moves on: the clones are taken at run time, but every window and
  prior-year count ends before 2026-12-10, so new commits do not change the
  counts unless history is rewritten.

Outputs:

- `out/summary.json`: every figure above, per organisation, variant, outcome
  and level, with the per-seed RRs, the match levels, the clone status of
  each repository and the files that carry the re-injury events.
- `out/fixfiles.csv`: one row per incident × fix file: prior-year changes,
  bucket, eligibility and the three outcomes.
- `out/controls_seed1.csv`: every control of seed 1 for each variant, with
  the fix file it stands for, its prior-year changes, how it was matched and
  its outcomes.

Paths and public URLs only; no names.

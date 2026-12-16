# Baseline study: are an incident's fix files more at risk than comparable files?

Status: **design stated before any outcome was computed** (commit of 2026-12-16).
The results section is added in a later commit by `baseline.py`'s output; the
design below is not changed after that, except for corrections listed under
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

## Reproduce

```
cd evidence/replay-baseline
python3 -I baseline.py
```

(Details are added with the results.)

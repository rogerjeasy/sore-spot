# Replay study, second organisation: GitLab.com production incidents (2021 to 2026)

Run date: 2026-12-10/11, as-of date 2026-12-10. Every number below comes from
`out/summary.json` and `out/followups.csv`, which `replay_gitlab.py` produces from
public GitLab data. No number was typed in by hand. This replicates the Wikimedia
study in `../replay/RESULTS.md` on a second organisation.

## The question

On a real project's public history, how often was the code an incident's fix
touched changed again while one of the incident's follow-up tasks was still
open? And how many different people made those changes?
(Same question and method as the Wikimedia study, adapted to GitLab's tools.)

## Answer

**In 166 GitLab.com production incidents of severity 1 or 2 (2021 to 2026) with 321 corrective-action follow-ups:**

| | All follow-ups | Follow-ups open > 60 days |
|---|---|---|
| Follow-ups (incidents) | 321 (166) | 146 (99) |
| Days open, median / p75 | 33.7 / 165.9 | 201.7 / 574.75 |
| **Fix files changed again while the follow-up was open** | **81.6%** | **95.2%** |
| Changes to those files while open, median / p75 | 10 / 72 | 69 / 327 |
| Different people who made them, median / p75 | 7 / 32 | 22.5 / 96.5 |
| Changed by 2 or more people while open | 71.0% | 88.4% |
| Changed by work that does not cite a follow-up of the incident (in the merge commit or MR description) | 80.7% | 95.2% |

A change is one merged MR (or one direct push) on the project's default branch.
Changes are human changes only. 9,605 changes by bot accounts were left out
(summed over rows; 1,773 of them are GitLab's "Automatic merge of …" sync
merges), and so were the fix MRs themselves.

**Per incident** (each incident's longest-open follow-up, n = 166): the fix files
were changed again while it was open in 85.5% of incidents. The median was 13
changes (p75 121.25) by 9 people (p75 59.75).

**Still open today** (9 follow-ups across 9 incidents, open a median of 699.5
days): median 126 changes by 61 people.

> **Baseline (added 2026-12-16).** Against matched files of the same repository
> and prior activity over the same windows, fix files were changed again 1.3×
> as often, and about 1× as often as files also changed in the fortnight the
> fix landed. Being touched by a *later incident's* fix is the specific signal
> (2.4×, 95% CI 1.8–3.2). See `../replay-baseline/RESULTS.md`.

### Sensitivity checks

| Variant | n | Changed while open | Changes, median / p75 | People, median / p75 |
|---|---|---|---|---|
| First 90 days of each window only | 321 | 79.4% | 8 / 39 | 5 / 19 |
| First 90 days, follow-ups open > 60 d | 146 | 90.4% | 27 / 116 | 13.5 / 51.75 |
| Strict footprint (only MRs linked in the incident description, or reverts) | 191 | 76.4% | 9 / 64 | 4 / 23.5 |
| Strict footprint, open > 60 d | 83 | 96.4% | 65 / 232.5 | 21 / 84 |
| `gitlab-org/gitlab` footprints only | 133 | 77.4% | 12 / 126 | 9 / 61 |
| Infrastructure footprints only (`gitlab-com/*` projects) | 50 | 84.0% | 4.5 / 20.5 | 3 / 9 |
| Only follow-ups created on or after the incident day, open > 60 d | 121 | 95.0% | 68 / 324 | 21 / 95 |

Means are much higher than medians (a mean of 191.55 changes by 40.54 people
overall). Most footprints sit in `gitlab-org/gitlab`, a very busy monorepo, and
a few fix files are shared hot spots. So we quote medians and p75.

## Compared with Wikimedia

Both columns come from script output: the Wikimedia figures are copied by
`replay_gitlab.py` from `../replay/out/summary.json` into the
`wikimedia_for_comparison` block of `out/summary.json`.

| | Wikimedia, all | GitLab, all | Wikimedia, open > 60 d | GitLab, open > 60 d |
|---|---|---|---|---|
| Follow-ups (incidents) | 133 (61) | 321 (166) | 83 (47) | 146 (99) |
| Days open, median | 196.8 | 33.7 | 634.5 | 201.7 |
| Fix files changed again while open | 86.5% | 81.6% | 98.8% | 95.2% |
| Changes, median / p75 | 4 / 36 | 10 / 72 | 13 / 61 | 69 / 327 |
| People, median / p75 | 3 / 9 | 7 / 32 | 5 / 14.5 | 22.5 / 96.5 |
| 2 or more people | 64.7% | 71.0% | 78.3% | 88.4% |
| First 90 days: changed / changes median / people median | 78.2% / 2 / 1 | 79.4% / 8 / 5 | 85.5% / 4 / 2 | 90.4% / 27 / 13.5 |

The share is about the same in both organisations: roughly four in five
follow-ups saw their fix's files changed again while they were open, and
nearly all of those open longer than 60 days did. GitLab closes its corrective
actions much sooner (median 33.7 days against 196.8), but its code moves much
faster, so the counts of changes and people are higher, not lower. The two
organisations differ in tooling, size and process, so the counts should not be
read as a like-for-like comparison; the share is the comparable figure.

## Three examples

The examples name no people. All the links are public.

1. **Users unable to use VSCode or JetBrains for Duo Chat, 10 Dec 2024** (severity 2).
   [Incident](https://gitlab.com/gitlab-com/gl-infra/production/-/issues/18980).
   The fix [gitlab-org/gitlab!175072](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/175072)
   touched 2 files. The corrective action
   [gitlab-org/gitlab#512433](https://gitlab.com/gitlab-org/gitlab/-/issues/512433)
   is **still open after 699.5 days**. In that time the two files were
   **changed 8 times by 8 people**, none of those in the first 90 days.
2. **Prometheus missing in all four gprd GKE clusters, 16 Nov 2023** (severity 2).
   [Incident](https://gitlab.com/gitlab-com/gl-infra/production/-/issues/17146).
   The fix [gitlab-helmfiles!3675](https://gitlab.com/gitlab-com/gl-infra/k8s-workloads/gitlab-helmfiles/-/merge_requests/3675)
   touched 4 infrastructure config files. The corrective action
   [observability/team#3225](https://gitlab.com/gitlab-com/gl-infra/observability/team/-/issues/3225)
   was **open 608.2 days**. In that time the files were **changed 25 times by
   7 people** (14 changes within the first 90 days). 8 more changes were by bots.
3. **Viewing personal-namespaced projects returning 500s, 12 Aug 2021** (severity 1).
   [Incident](https://gitlab.com/gitlab-com/gl-infra/production/-/issues/5340).
   The fixes [gitlab-org/gitlab!68051](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/68051)
   and [gitlab-org/gitlab!68072](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/68072)
   touched 6 files. The corrective action
   [team-tasks#976](https://gitlab.com/gitlab-org/quality/quality-engineering/team-tasks/-/issues/976)
   was **open 134.6 days**. In that time the files were **changed 57 times by
   34 people**, 42 of those changes within the first 90 days.

## Method (what `replay_gitlab.py` does)

The Wikimedia method maps onto GitLab like this: report page → incident issue,
Gerrit change → merged MR, Phabricator task → corrective-action issue.

1. **Incidents.** It lists every issue labelled `incident` in
   [gitlab-com/gl-infra/production](https://gitlab.com/gitlab-com/gl-infra/production)
   created from 2021-01-01 to the as-of date: 6,577 issues, 765 of them labelled
   `severity::1` or `severity::2`. Only severity 1 and 2 are studied (see the bias
   section for why). The incident date is the UTC day the issue was created.
2. **Follow-ups.** The REST issue-links endpoint answers 401 without a token, so
   the linked items come from the public GraphQL API (work item `LINKED_ITEMS`
   widget). The script also reads the description's "Corrective Actions"
   section, which the incident template provides, and extracts the issue links
   in it. A follow-up is a public issue, linked either way, that carries the
   `corrective action` label. Issues labelled `incident` are never follow-ups.
   An issue that answers under two paths (its project moved) counts once.
3. **Fix MRs and footprint.** Candidate MRs are the incident's
   `related_merge_requests` plus MRs linked in its description. Fix MRs are the
   candidates in `gitlab-org/*` or `gitlab-com/*` merged from the incident date
   (00:00 UTC) up to 14 days after it. The footprint is the files they changed
   (MR diffs), keyed by project. MRs into a non-default branch are mapped to the
   default branch. Footprints over 40 files are skipped, as in the Wikimedia
   study. The median footprint is 6 files and the largest used is 39.
4. **Follow-up window.** Each follow-up's `created_at` and `closed_at` come from
   the API. A follow-up still open closes on `--asof` (2026-12-10). The window
   runs from max(follow-up created, last fix merged) to that close date.
   Follow-ups created more than a year after the incident are dropped.
5. **Contacts.** For each footprint file the script lists the default branch's
   first-parent history in the window
   (`/repository/commits?path=…&first_parent=true`). On GitLab's projects each
   first-parent commit is one merged MR (or a direct push), dated when it
   reached the default branch. Fix MRs are dropped. The MR is read from the
   merge commit's `See merge request …` trailer (both the `group/project!123`
   and the URL form), and its author comes from the MR list API (50 MRs per
   call). People are distinct MR author ids. If no public MR is found (direct
   pushes, merges from the private security mirror), the commit author's
   hashed e-mail is used instead: 267 of the 61,487 counted human changes
   (summed over rows). Authors with the API's `bot` flag, or a bot-like name,
   are excluded. Only counts are stored, never names.
6. **Checks.** We recounted two rows against the live API with a separate
   script (fresh requests, no cache, one MR request per change instead of the
   batched list):
   - Incident [3521](https://gitlab.com/gitlab-com/gl-infra/production/-/issues/3521),
     follow-up [gitlab-org/gitlab#322190](https://gitlab.com/gitlab-org/gitlab/-/issues/322190):
     11 changes in the exact window (12 with a ±1-day margin), 2 by bots, so 9 human
     changes by 9 people. The script has 9 human changes by 9 people and 2 bot changes.
   - Incident [19454](https://gitlab.com/gitlab-com/gl-infra/production/-/issues/19454),
     follow-up [gitlab-org/gitlab#524599](https://gitlab.com/gitlab-org/gitlab/-/issues/524599):
     20 changes in the exact window (22 with ±1 day), 1 by a bot, so 19 human changes
     by 16 people. The script has 19 human changes by 16 people and 1 bot change.

   In both rows the follow-up's open and close dates, its `corrective action`
   label, the fix MR and its file count (20 and 21 files) matched. The check
   re-implements the same method; it confirms the script does what this section
   says, not that the method is the right one.

## What could not be linked, and the selection bias

Of the 6,577 incident issues from 2021 to 2026, 1,312 had at least one
corrective-action candidate (a linked item with the label, or an issue in a
Corrective Actions section). 385 of those are severity 1 or 2.
**166 were studied: 43.1% of the 385 severity 1-2 candidates, and 21.7% of all
765 severity 1-2 incidents.** Of the 385 candidates:

- **77 link no MR at all.** Many incidents are in infrastructure, a vendor, or a
  manual operation, or the fix lives on the non-public ops instance. As in the
  Wikimedia study, the footprint exists only when the fix is a public code
  change that is linked.
- 73 have no public issue with the `corrective action` label. 117 issues listed
  under Corrective Actions carry no such label and were not counted.
- 45 link MRs, but none was merged within 14 days of the incident date. Across
  all candidate incidents, 119 linked MRs were merged before the incident day
  (usually the cause or background), 179 later than 14 days, 101 were never
  merged, and 37 were in projects outside `gitlab-org/` and `gitlab-com/`.
- 16 have a footprint larger than 40 files.
- 8 have no follow-up with a usable window.

Among the candidate follow-ups of the studied and dropped incidents:

- 53 were closed before the fix merged, so they were never open alongside it.
- 51 were not public, had moved, or were deleted.
- 45 were the same issue reached under a second, older project path.

The studied incidents by year are 51, 26, 28, 29, 20 and 12 for 2021 to 2026.
23 are severity 1 and 143 severity 2. Of the 321 follow-ups, 236 were found only
as linked items, 49 only in the Corrective Actions section, and 36 both ways.

**Bias, stated plainly:**

- **Severity 1 and 2 only.** Fetching every follow-up's file history for all
  1,312 candidates did not fit the unauthenticated rate limits. Severity 1 and 2
  incidents are the ones that most need corrective actions, so they are the
  natural subset, but the result says nothing about severity 3 and 4.
- The sample favours incidents whose fix was a public MR in GitLab's own
  projects. Most footprints are in `gitlab-org/gitlab`, the main monorepo:
  133 follow-ups are in `gitlab-org/gitlab` only, against 50 in infrastructure
  projects only. The two subsets give the same share (77.4% and 84.0%), but the
  monorepo has far higher counts.
- Incidents that link their fixes and corrective actions may come from more
  careful teams.

## Limits

- **File, not lines.** A contact here is a change to the same file. Sore Spot
  would anchor more finely, so these counts are an upper bound for line-level
  contact.
- **"Fix" is heuristic.** It means an MR related to or linked from the incident
  and merged within 14 days. `related_merge_requests` returns any MR that
  mentions the incident, so a same-day cause, a revert or a runbook edit can fall
  in. The strict variant (MRs linked in the incident description, or reverts)
  gives the same picture.
- **Short windows on GitLab.** GitLab's corrective actions close fast (median
  33.7 days), so many windows are short and 59 follow-ups saw no change at all.
  Long-open follow-ups raise the counts; the first-90-days variant controls for
  this: 79.4% of follow-ups were still changed within 90 days, median 8 changes
  by 5 people.
- **First-parent history.** Counting first-parent commits gives one change per
  merged MR. GitLab's default branch also receives "Automatic merge of …" sync
  merges by a bot account (1,773 inside windows, summed over rows). They are excluded as bot
  changes, and any MR that reached the default branch only through such a sync
  is not counted, so this undercounts rather than overcounts.
- **People are MR authors.** Co-authors, reviewers and mergers are not counted.
- **No baseline.** We do not compare against the same files outside the window.
  So this shows contact with unfinished work. It does not show that the incident
  made the files busier. It does not claim any incident would have been
  prevented.
- Follow-up work itself is included in the headline counts. Excluding changes
  whose merge commit or MR description cites a follow-up of the incident barely
  moves anything (80.7% vs 81.6%). The exclusion works only when the work cites
  the issue.
- Links are read as they stand on the run date (linked items, descriptions),
  not as they stood when the incident was open.
- **Rate limits.** gitlab.com answered 429 (`unauthenticated_traffic_per_ip`,
  about an hour) on GraphQL and on the issue endpoints of some infrastructure
  projects. The script never caches a 429. It marks the incident "deferred" and
  a later run completes it. The final run had no deferred incidents and made 0
  network calls.

## Reproduce

```
cd evidence/replay-gitlab
python3 replay_gitlab.py --asof 2026-12-10
```

- Requires `python3` with `requests`.
- Re-runs read `cache/` (4,751 raw API responses, about 527 MB, mostly MR
  descriptions) and make 0 network calls.
- Delete `cache/` to refetch. A first run makes about as many requests as there
  are cached responses, at most one per second, with the generic User-Agent
  `incident-replay-research/1.0`. Expect several hours, and expect to re-run
  after a rate-limit reset to complete deferred incidents. Issues and links may
  have changed since, so the numbers can drift.
- `--asof` fixes the end date for follow-ups that are still open.
  `--severities 1,2` (the default) chooses the severities studied.
  `--max-incidents N` studies a reproducible random subset of N candidates.
- Set `REPLAY_VERBOSE=1` to log every network call.

Outputs:

- `out/summary.json`: every figure above, plus the Wikimedia comparison block.
- `out/followups.csv`: one row per incident × follow-up, with counts and URLs
  and no names.
- `out/incidents.json`: why each incident was or was not studied.

`cache/` holds raw public API responses, which include contributor names and
e-mail addresses. It is git-ignored. Leave it out if this folder is published.

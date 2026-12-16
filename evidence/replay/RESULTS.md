# Replay study: real incident history (Wikimedia, 2019 to 2025)

Run date: 2026-12-08. Every number below comes from `out/summary.json` and
`out/followups.csv`, which `replay.py` produces from public data. No number was
typed in by hand.

## The question

On a real project's public history, how often was the code an incident's fix
touched changed again while one of the incident's follow-up tasks was still
open? And how many different people made those changes?
(Method: section 14.3 of `docs/sore-spot-description.md`.)

## Answer

**In 61 Wikimedia incidents (2019 to 2025) with 133 follow-up tasks:**

| | All follow-ups | Follow-ups open > 60 days |
|---|---|---|
| Follow-ups (incidents) | 133 (61) | 83 (47) |
| Days open, median / p75 | 197 / 763 | 635 / 1,549 |
| **Fix files changed again while the follow-up was open** | **86.5%** | **98.8%** |
| Changes to those files while open, median / p75 | 4 / 36 | 13 / 61 |
| Different people who made them, median / p75 | 3 / 9 | 5 / 14.5 |
| Changed by 2 or more people while open | 64.7% | 78.3% |
| Changed by work not tagged to the follow-up (no `T<id>` of the incident's follow-ups in the commit message) | 82.0% | 97.6% |

Changes are human changes only. 120 changes by bot accounts were left out, and
so were the fix changes themselves.

**Per incident** (each incident's longest-open follow-up, n = 61): the fix files
were changed again while it was open in 91.8% of incidents. The median was 13
changes (p75 67) by 5 people (p75 16).

**Still open today** (33 follow-ups across 19 incidents, open a median of 1,551
days): median 45 changes by 8 people.

> **Baseline (added 2026-12-16).** Against matched files of the same repository
> and prior activity over the same windows, fix files were changed again 1.3×
> as often, and about 1× as often as files also changed in the fortnight the
> fix landed. Being touched by a *later incident's* fix is the specific signal
> (2.4×, 95% CI 1.8–3.2). See `../replay-baseline/RESULTS.md`.

### Sensitivity checks (the result does not depend on one choice)

| Variant | n | Changed while open | Changes, median / p75 | People, median / p75 |
|---|---|---|---|---|
| First 90 days of each window only | 133 | 78.2% | 2 / 11 | 1 / 4 |
| First 90 days, follow-ups open > 60 d | 83 | 85.5% | 4 / 18 | 2 / 4.5 |
| Strict footprint (only fixes listed under Actionables, or reverts) | 58 | 82.8% | 6 / 20.25 | 3 / 5 |
| Strict footprint, open > 60 d | 36 | 100% | 9.5 / 23 | 4 / 5 |
| Application code only (no `operations/*` repository in the footprint) | 33 | 75.8% | 9 / 20 | 4 / 5 |
| Only tasks created on or after the incident day, open > 60 d | 63 | 98.4% | 13 / 54 | 4 / 13 |

Means are much higher than medians (for example a mean of 157 changes overall).
That is because a few footprints sit in very busy files, such as a shared
MediaWiki config file, so we quote medians and p75.

## Three examples

The examples name no people. All the links are public.

1. **Cite + VisualEditor list-defined reference disappearances, 17 Jul 2025.**
   [Incident report](https://wikitech.wikimedia.org/wiki/Incidents/2025-07-17_Cite_%2B_VisualEditor_list-defined_reference_disappearances).
   The fix was a revert, [1170800](https://gerrit.wikimedia.org/r/c/mediawiki/extensions/Cite/+/1170800)
   with its backport [1171031](https://gerrit.wikimedia.org/r/c/mediawiki/extensions/Cite/+/1171031),
   on one file, `modules/ve-cite/ve.dm.MWReferencesListNode.js`.
   The follow-up [T400803](https://phabricator.wikimedia.org/T400803) (tech debt on how
   references-list item ids are used) is **still open after 496 days**. In that time the
   file was **changed 26 times by 5 people**, 9 of those changes within the first 90 days.
2. **World Cup traffic, 18 Dec 2022.**
   [Incident report](https://wikitech.wikimedia.org/wiki/Incidents/2022-12-18_World_Cup).
   The emergency fixes [868867](https://gerrit.wikimedia.org/r/c/mediawiki/extensions/DiscussionTools/+/868867),
   [868869](https://gerrit.wikimedia.org/r/c/mediawiki/extensions/DiscussionTools/+/868869)
   and [869169](https://gerrit.wikimedia.org/r/c/mediawiki/extensions/DiscussionTools/+/869169)
   touched 2 DiscussionTools files. The follow-up [T325598](https://phabricator.wikimedia.org/T325598)
   (avoid uncached page-info API calls) was **open 98 days**. In that time the two files
   were **changed 13 times by 5 people**.
3. **App server latency, 4 Feb 2020.**
   [Incident report](https://wikitech.wikimedia.org/wiki/Incidents/2020-02-04_app_server_latency).
   The fixes [570084](https://gerrit.wikimedia.org/r/c/mediawiki/extensions/Wikibase/+/570084)
   and [570089](https://gerrit.wikimedia.org/r/c/mediawiki/core/+/570089)
   touched 3 files in Wikibase and MediaWiki core. The follow-up [T244843](https://phabricator.wikimedia.org/T244843)
   (a service-to-service HTTP proxy) was **open 749 days**. In that time the files were
   **changed 20 times by 11 people**.

## Method (what `replay.py` does)

1. **Incidents.** It lists every non-redirect page `Incidents/YYYY-MM-DD …` on
   wikitech dated 2019 or later: 279 pages. It reads their wikitext through the
   MediaWiki API, using the revision current on the run date.
2. **Links.** It extracts every Gerrit change linked anywhere in the report (URL
   forms, `{{Gerrit|…}}`, `[[gerrit:…]]`, Change-Ids). It extracts the
   Phabricator tasks found in a section whose heading matches
   actionable / follow-up / action items / corrective.
3. **Fix changes and footprint.** Fix changes are the linked changes that were
   merged from the incident date (00:00 UTC) up to 14 days after it. The
   footprint is the files they modified, keyed by repository and branch.
   Backport branches (`wmf/*`, `REL1_*`) are mapped to `master`. Footprints are
   small: the median is 1 file and the maximum is 19.
4. **Follow-up window.** It reads each task's public Phabricator page. The task
   was created at the "Authored By" timestamp. It closed at the last
   "closed this task as …" or "changed the task status … to
   Resolved/Declined/Invalid", or a merge into another task. A task still open
   or stalled closes on `--asof` (2026-12-08).
   The window runs from max(task created, last fix merged) to that close date.
   Tasks created more than a year after the incident are dropped.
5. **Contacts.** It runs this Gerrit query:
   `project:P branch:B status:merged mergedafter:… mergedbefore:… (path:"f1" OR …)`.
   It deduplicates the results by Change-Id and drops the fix changes. A change
   counts for a follow-up if it was merged inside that follow-up's window.
   People are distinct owner account ids. Owners that look like bots are
   excluded. Only counts are stored, never names.
6. **Checks.** We recounted one row by hand against the live APIs: 2021-07-20
   asw-a2-codfw, T286881. We got 153 changes by 23 people with a ±1-day margin;
   the script has 151 by 23. The 2 extra are the margin. The task's open and
   close dates matched the page.

## What could not be linked, and the selection bias

Of the 279 incident pages from 2019 to 2026, **61 were studied (22%)**:

- **179 (64%) link no Gerrit change at all.** Many incidents are in hardware,
  network, a vendor, or a manual operation, or the report names no fix. This is
  the main limit: the footprint exists only when the fix is a code change and is
  linked.
- 26 link a change but have no follow-up task in an Actionables-style section.
- 13 link changes, but none was merged within 14 days of the incident date.
  Across all pages, 35 of the linked changes were merged before the incident day
  (these are usually the cause or background). 9 were merged later than 14 days,
  and 7 were never merged.

Among the linked tasks of the studied incidents:

- 7 were closed before the fix merged, so they were never open alongside it.
- 4 closed tasks had no close event in the page timeline.
- 1 task was not public (probably a security task).

No repository was gone. Every Gerrit query succeeded.

The studied incidents by year are 13, 13, 10, 9, 5, 8 and 3 for 2019 to 2025.
None of the 3 pages from 2026 qualified.

**Bias, stated plainly:**

- The sample favours incidents whose fix was a code or config change in Gerrit.
  68% of the studied follow-ups (91 of 133) have a footprint only in `operations/*`
  repositories (puppet, mediawiki-config, deployment-charts, dns). Infrastructure
  config files are busier than most code. The application-code-only subset is
  smaller (33 follow-ups) but gives a similar picture: 75.8% changed, median 9
  changes by 4 people.
- Reports that link their fixes may come from more careful teams.

## Limits

- **File, not lines.** A contact here is a change to the same file. Sore Spot
  would anchor more finely, so these counts are an upper bound for
  line-level contact.
- **"Fix" is heuristic.** It means a change linked in the report and merged
  within 14 days. A same-day change that caused the incident can fall in too. It
  touches the same code, but it is not strictly "the fix". The strict variant
  (fixes listed under Actionables, or reverts) gives the same picture.
- **Long-open tasks.** Some open tasks are de facto abandoned, and long windows
  raise the counts. The first-90-days variant controls for this: 78% of
  follow-ups were still changed within 90 days, median 2 changes by 1 person.
- **No baseline.** We do not compare against the same files outside the window.
  So this shows contact with unfinished work. It does not show that the incident
  made the files busier. It does not claim any incident would have been
  prevented.
- Follow-up work itself is included in the headline counts. Excluding commits
  that cite a follow-up task id barely moves anything (82.0% vs 86.5%). The
  exclusion works only when the commit cites the task id.
- Phabricator dates come from the public HTML, because the conduit API needs a
  token. Gerrit `mergedafter`/`mergedbefore` are padded by ±1 day, then filtered
  exactly on `submitted` (UTC).

## Related dataset (checked, cited, not used as the source)

Pope & Sillito, *Characterizing Post-Incident Software Evolution*, arXiv:2610.27380
(Oct 2026), publish a replication package at
https://github.com/BYU-SE/characterizing-post-incident-evolution-at-wikimedia.
It links Wikimedia incident reports to tasks and code reviews from 2015 to 2025:
1,302 tasks and 2,203 code reviews.

We did not use it as the source, for three reasons:

- Its committed data is the summary `ir_summary.json`. The raw `data/`
  extracts described in its README are not in the repository.
- It records only the code reviews linked from Actionables. For 2019 and later,
  only 36 of its 259 incidents have such a direct code review, and 30 have both
  one and a task.
- It does not record the later changes to the fix's files.

Our own scrape links Gerrit changes anywhere in the report. A copy of its
`ir_summary.json`, as fetched, is in `cache/byu/`.

## Reproduce

```
cd evidence/replay
python3 replay.py --asof 2026-12-08
```

- Requires `python3` with `requests`.
- The first run makes about 400 polite requests, 1 s apart, with a generic
  research User-Agent.
- Re-runs read `cache/` (63 MB of raw API responses) and make 0 network calls.
- Delete `cache/` to refetch. Wiki pages may have been edited since, so the
  numbers can drift.
- `--asof` fixes the end date for tasks that are still open.

Outputs:

- `out/summary.json`: every figure above.
- `out/followups.csv`: one row per incident × follow-up, with counts and URLs
  and no names.
- `out/incidents.json`: why each incident was or was not studied.

`cache/` holds raw public API responses, which include contributor names.
Leave it out if this folder is published.

## The sample world built from this study

Sore Spot's "Wikimedia public record, replayed" sample world uses five of the incidents
above, as of 12 February 2020. Its run-ins are not typed in: `sample_world.py` lists them
from `cache/` with the rule above (a later human change to a fix file, inside a follow-up's
open window, on or before that day) and writes
`src/backend/sample/data/wikimediaMerged.ts` and `wikimediaRunIns.ts`. People become
"Contributor N". It makes no network calls. 86 run-ins by 17 people.

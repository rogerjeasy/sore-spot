# Re-injury study: later incidents whose fix hit the same files while an earlier follow-up was still open

Run date: 2026-12-16. Every number below comes from `out/summary.json` and
`out/pairs.csv`, which `reinjury.py` produces from the data of the two replay
studies (`../replay/`, Wikimedia; `../replay-gitlab/`, GitLab.com), plus public
API responses it fetched to widen the pool of later incidents. No number was
typed in by hand.

## The question

An incident (A) is fixed, and a follow-up task is opened for the real fix. While
that follow-up is still open, how often does a later incident (B) need a fix
that changes the same files A's fix changed? In other words: how often did the
same code get hurt again while the real fix was still unshipped?

## Answer

**File level** (the headline). Later incident B's fix changed at least one file
that A's fix had changed, on a day when one of A's follow-ups was open:

| | Wikimedia (2019 to 2025) | GitLab.com, severity 1-2 (2021 to 2026) |
|---|---|---|
| Earlier incidents A (those the replay study studied: a fix footprint and at least one follow-up with an open window) | 61 | 166 |
| Pool of later incidents B (incidents with a usable fix footprint) | 85 of 279 incident pages | 360 of 765 incidents |
| **A re-injured while a follow-up was open** | **9 of 61 (14.8%)** | **48 of 166 (28.9%)** |
| (A, B) pairs | 16 | 248 |
| Distinct later incidents B involved | 12 | 123 |
| Days from A to B: median (min to max) | 275.5 (1 to 1,049) | 276.5 (1 to 1,841) |
| Days the follow-up had already been open on B's day, median | 272 | 270 |
| Pairs whose follow-up is still open today | 12 (6 incidents A) | 6 (3 incidents A) |
| Pairs whose follow-up closed later: days from B to the close, median | 265 (n = 4) | 505.5 (n = 242) |
| Pairs in which B's fix cites one of A's follow-ups | 0 | 0 |
| For context: later incidents whose fix hit A's files at any time after A, open follow-up or not | 35 pairs | 783 pairs |

So, at file level, about **one in seven** Wikimedia incidents and **between one
in four and one in three** GitLab incidents had their fixed code hurt again by a
later incident before their follow-up was done. Re-injury is far rarer than the
replay studies' "fix files changed again while the follow-up was open" (86.5%
and 81.6%): most of those changes were ordinary work, not another incident.

GitLab's pairs are concentrated: one incident A accounts for 38 pairs and the
top five for 119 of the 248. Wikimedia's re-injured incidents have 1 to 4
pairs each.

### Much of it is busy shared files: read this before quoting the headline

Many pairs share only a file that nearly every change touches. `reinjury.py`
measures how busy each file was, from the history the replay studies already
fetched (all merged changes to the file, bots included, averaged over the
periods those studies queried), and recomputes without busy files:

| Variant | Wikimedia: A re-injured | pairs | GitLab: A re-injured | pairs |
|---|---|---|---|---|
| **Headline, file level** | **9 / 61 (14.8%)** | **16** | **48 / 166 (28.9%)** | **248** |
| Drop files averaging > 7 changes a week | 7 / 61 (11.5%) | 9 | 38 / 166 (22.9%) | 170 |
| Drop files averaging > 1 change a week | 5 / 61 (8.2%) | 6 | 25 / 166 (15.1%) | 52 |
| Later incidents only among the replay study's own 61 / 166 | 8 / 61 (13.1%) | 12 | 38 / 166 (22.9%) | 122 |
| B at least 7 days after A | 9 / 61 | 15 | 47 / 166 | 243 |
| Drop pairs where B's fix cites one of A's follow-ups | 9 / 61 (no change) | 16 | 48 / 166 (no change) | 248 |
| **Looser: same repository/project, not same file** | 40 / 61 (65.6%) | 416 | 127 / 166 (76.5%) | 3,898 |

The files behind the most pairs (pairs counted per file; a pair can share more
than one file):

- **Wikimedia.** `operations/mediawiki-config` `wmf-config/InitialiseSettings.php`
  (about 14.6 changes a week) is in 7 of the 16 pairs.
  `operations/puppet` `hieradata/common/service.yaml` (2.5 a week) is in 3, and
  `operations/dns` `admin_state` (0.7 a week) is in 2. **All 16 Wikimedia pairs
  are in `operations/*` configuration repositories; none is in application
  code.**
- **GitLab.** `gitlab-org/gitlab` `db/structure.sql` (about 18.8 changes a
  week; it changes with every database migration) is in 67 of the 248 pairs.
  The production Kubernetes values file `releases/gitlab/values/gprd.yaml.gotmpl`
  (3.7 a week) is in 42, its staging twin in 25, `Gemfile.lock` (8.2 a week) in
  21, `Gemfile` in 19 and the translations template `locale/gitlab.pot` (53 a
  week) in 13. 152 pairs (39 incidents A) share a file in a `gitlab-org/*`
  project and 96 pairs (16 incidents A) share only `gitlab-com/*`
  infrastructure files.

The honest summary: **file-level re-injury while a follow-up was open happened
to 8% to 15% of Wikimedia incidents and 15% to 29% of GitLab incidents,
depending on whether busy shared files count.** At repository level it is the
majority in both organisations, but a shared repository says little.

## Three examples

The examples name no people. All the links are public. Each was checked against
the live pages on 2026-12-16 (see "Checks" below). Note that in all three the
follow-up's topic is not the same as the later incident's cause: what links
them is the code, which is the point of the study and also its main limit.

1. **Wikimedia, the same Varnish file, two later incidents.**
   [Incident 2019-06-03 eqiad port saturation](https://wikitech.wikimedia.org/wiki/Incidents/2019-06-03_eqiad-port-saturation).
   Its fix [514005](https://gerrit.wikimedia.org/r/c/operations/puppet/+/514005)
   ("vcl: temporarily block abusive User-Agent") changed one file,
   `modules/varnish/templates/upload-frontend.inc.vcl.erb`. The follow-up
   [T224888](https://phabricator.wikimedia.org/T224888) ("Network port
   utilization alerts should be paging") was opened the same day.
   **102 days later**, the [2019-09-13 maps incident](https://wikitech.wikimedia.org/wiki/Incidents/2019-09-13_maps)
   was fixed by 4 changes to that same file
   ([536549](https://gerrit.wikimedia.org/r/c/operations/puppet/+/536549),
   [536583](https://gerrit.wikimedia.org/r/c/operations/puppet/+/536583),
   [536588](https://gerrit.wikimedia.org/r/c/operations/puppet/+/536588),
   [536595](https://gerrit.wikimedia.org/r/c/operations/puppet/+/536595)).
   **246 days later**, the [2020-02-04 maps incident](https://wikitech.wikimedia.org/wiki/Incidents/2020-02-04_maps)
   was fixed by 4 more changes to it
   ([570129](https://gerrit.wikimedia.org/r/c/operations/puppet/+/570129),
   [570140](https://gerrit.wikimedia.org/r/c/operations/puppet/+/570140),
   [570143](https://gerrit.wikimedia.org/r/c/operations/puppet/+/570143),
   [570147](https://gerrit.wikimedia.org/r/c/operations/puppet/+/570147)).
   T224888 was closed as Resolved on 2020-02-05, the day after the second.
   The file averaged about 0.4 changes a week, so this is not a hot file.
2. **GitLab, CI job queueing code, 1,004 days apart.**
   [Incident 8541, 14 Mar 2023](https://gitlab.com/gitlab-com/gl-infra/production/-/issues/8541)
   (severity 2, "PatroniServiceRailsPrimarySqlApdexSLOViolation"). One of its
   fixes, [gitlab-org/gitlab!114732](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/114732)
   ("Only create join record once the build is assigned to a runner"), changed
   `app/services/ci/register_job_service.rb` and its spec. The corrective action
   [gitlab-org/gitlab#397064](https://gitlab.com/gitlab-org/gitlab/-/issues/397064)
   ("Sidekiq DB load balancing errors are misleading during incidents") was
   opened on 17 Mar 2023. **1,004 days after the incident**, with #397064 still
   open, [incident 20996, 12 Dec 2025](https://gitlab.com/gitlab-com/gl-infra/production/-/work_items/20996)
   (severity 2, "Jobs stuck in pending state with no corresponding entry in
   ci_pending_builds table") was fixed by 4 MRs that all changed
   `register_job_service.rb`:
   [!216338](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/216338),
   [!215898](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/215898),
   [!216672](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/216672) and
   [!217210](https://gitlab.com/gitlab-org/gitlab/-/merge_requests/217210)
   (merged 13 to 24 Dec 2025). #397064 was closed on 19 May 2026, **158 days
   after incident 20996**. The file averaged about 0.3 changes a week. Incident 8541
   is in 7 more pairs, with later incidents whose fixes changed other files
   of its footprint.
3. **Wikimedia, still open today.**
   [Incident 2019-02-11 varnish](https://wikitech.wikimedia.org/wiki/Incidents/2019-02-11_varnish).
   Its fix [488445](https://gerrit.wikimedia.org/r/c/operations/puppet/+/488445)
   ("Move evaluation of wikimedia_trust/nets to puppet") changed 3 Varnish
   files, including `modules/varnish/manifests/instance.pp`. The follow-up
   [T216140](https://phabricator.wikimedia.org/T216140) ("Investigating using
   CI to automate testing VCL changes against all cluster/dc combos") was
   opened on 14 Feb 2019. **331 days later**, the fix of the
   [2020-01-08 mw-api incident](https://wikitech.wikimedia.org/wiki/Incidents/2020-01-08_mw-api),
   [563174](https://gerrit.wikimedia.org/r/c/operations/puppet/+/563174)
   ("varnish: raise severity of child restart to critical"), changed
   `instance.pp` again. **T216140 is still open** (status Open, priority Low),
   more than 7 years after it was opened. `instance.pp` averaged about 0.1
   changes a week, one of the quietest files in the study.

## Method (what `reinjury.py` does)

1. **Earlier incidents A** are exactly the incidents each replay study studied
   (61 Wikimedia, 166 GitLab). Their follow-ups and open windows are read
   unchanged from that study's `out/followups.csv`: a window runs from
   max(follow-up created, last fix merged) to the follow-up's close, or to the
   study's as-of date (2026-12-08 Wikimedia, 2026-12-10 GitLab) if it is still
   open.
2. **Fix footprints** are rebuilt with the replay studies' own code (the script
   imports `replay.py` and `replay_gitlab.py` and calls their functions): the
   changes or MRs linked from the incident and merged from the incident day
   (00:00 UTC) up to 14 days after it, and the files they changed, keyed by
   repository and branch (Wikimedia) or project (GitLab). Footprints of more
   than 40 files are left out, as in the replay studies. For all 61 and all 166
   studied incidents, the rebuilt fix list and file count match the published
   `out/incidents.json` exactly.
3. **Later incidents B** come from a wider pool, because B needs a fix but not
   a follow-up of its own:
   - Wikimedia: every incident page from 2019 on (279). 85 have a usable
     footprint: the 61 studied plus 24 that the replay study dropped only for
     having no follow-up task.
   - GitLab: every severity 1 or 2 incident from 2021 on (765). 360 have a
     usable footprint. The replay study had fetched fix MRs only for incidents with a
     usable corrective-action follow-up, so this run fetched the rest
     (related MRs, MR files) from the public API.
4. **A pair (A, B)** counts when B's incident day is later than A's, one of A's
   follow-ups was open on B's incident day (window start ≤ B's day ≤ window
   end, in UTC days), and a fix of B that is not also one of A's fixes changed a
   file in A's footprint. The repository variant only asks for a shared
   repository or project.
5. **Busy files.** For each footprint file, the number of distinct merged
   changes in the history the replay studies fetched, divided by the length of
   the periods they queried. Bots are included because a busy file is busy
   either way. Files with no queried history, or less than a week of it, get no
   rate and are never dropped (2 of the GitLab shared files; none for
   Wikimedia).
6. **Citations.** A pair is flagged if B's fix commit message (Wikimedia) or MR
   title and description (GitLab) cites one of A's follow-ups. None does at
   file level, so no pair is B simply carrying out A's follow-up.

## Checks

- **Rebuild check.** All 61 Wikimedia and 166 GitLab studied incidents rebuild
  to the same fix changes and footprint size as the published replay studies
  (`studied_incidents_rebuilt_matching_published` in `out/summary.json`).
- **Live check of the three examples (2026-12-16)**, with fresh requests and no
  cache:
  - Wikimedia: the wikitext of the five incident pages links the fix changes
    named above. Gerrit shows each change merged on the dates used and changing
    the files named. T224888's page shows "Closed, Resolved", created
    2019-06-03 14:44 UTC and closed 2020-02-05 17:59 UTC. T216140's page shows
    "Open, Low", created 2019-02-14 14:11 UTC, with no close event.
  - GitLab: the API shows incident 8541 and 20996 as severity 2 with the titles
    above. Their related MRs include the fix MRs named, with the merge dates
    used. The MR diffs show each named MR changing
    `app/services/ci/register_job_service.rb`. #397064 carries the
    `corrective action` label, was created 2023-03-17 and closed 2026-05-19.
  The check confirms that the examples are as described. It does not check the
  method.

## Limits

- **Same file is not same cause.** A pair says that two incidents' fixes
  changed the same file while A's follow-up was open. It does not say that B
  was caused by A's unfinished follow-up, or that finishing the follow-up would
  have prevented B. In the examples, the follow-ups are about alerting,
  testing and error messages, not the later bug.
- **Busy files inflate the headline.** See the busy-file table. The "> 1 change
  a week" cut is a judgement call, so both cuts are given. The busy-ness rates
  come from the windows the replay studies happened to query, not from a fixed
  calendar period.
- **No baseline here; see `../replay-baseline/`.** This study does not
  compare with how often two unrelated incidents' fixes share a file by
  chance, or with the same files when no follow-up was open. The baseline
  study compares fix files with matched files of the same repository and
  prior activity over the same windows: fix files were 2.4× as likely to be
  touched by a later incident's fix while the follow-up was open (95% CI
  1.8–3.2; Wikimedia 4.1×, GitLab.com 2.3×). Long-open follow-ups catch more later incidents simply because they are
  open longer: the median follow-up had been open about 270 days on B's day in
  both organisations. The "any time after A" row (35 and 783 pairs) shows how
  many overlapping later incidents there were in total; it is context, not a
  baseline.
- **Small numbers for Wikimedia.** 9 incidents and 16 pairs. One percentage
  point is less than one incident.
- **Concentration at GitLab.** A few incidents with long-open follow-ups and
  fixes in busy monorepo files produce most pairs.
- **Linking limits carry over.** Only incidents whose fix was a linked, public
  code change can take part (85 of 279 Wikimedia pages, 360 of 765 GitLab
  severity 1-2 incidents). GitLab severity 3 and 4 incidents are not in the
  pool. "Fix" is the replay studies' heuristic (linked, merged within 14 days);
  a same-day change that caused the incident can fall in. A GitLab MR that
  mentions two incidents counts as a fix of both. That is why the examples were
  checked by hand.
- **Day resolution.** Open windows and incident dates are compared by UTC day.
  One Wikimedia pair and five GitLab pairs are less than 7 days apart and may
  be the same event reported twice. The "at least 7 days" row drops them.
- **Data as of the replay studies' runs.** Follow-up states are those of
  2026-12-08 (Wikimedia) and 2026-12-10 (GitLab). Pages and links may have
  changed since.

## Reproduce

```
cd evidence/replay-reinjury
python3 -I reinjury.py
```

- Requires `python3` with `requests` (imported by the replay scripts).
- Reads the replay studies' outputs (`../replay/out/`, `../replay-gitlab/out/`)
  and caches (`../replay-gitlab/cache/`, and the Wikimedia cache at
  `../replay/cache/` or, where it was kept on this machine,
  `codegeist-2026/evidence/replay/cache/`). It never writes to them.
- Anything not in those caches is fetched from the same public APIs, at most
  one request a second, and cached under `./cache/` (git-ignored; it holds raw
  API responses, which include contributor names). This run fetched 901
  GitLab responses and 52 Gerrit responses. A re-run makes 0 network calls
  (`network_calls_this_run` in `out/summary.json`).
- `--org wikimedia` or `--org gitlab` runs one organisation, and writes only
  that organisation to `out/`.

Outputs:

- `out/summary.json`: every figure above, per organisation and variant,
  including the busy-ness rate of every shared file.
- `out/pairs.csv`: one row per file-level (A, B) pair with an open follow-up:
  dates, the follow-up, the shared files, both incidents' fix URLs. No names.
- `out/pool.json`: every incident in each pool, its footprint size and why it
  could or could not take part. No names.

# Sore Spot

**An incident is not over when service is restored. It is over when the follow-up ships.**

After an incident, the real fix is promised as follow-up work, and the code keeps changing
while it waits. Sore Spot, a Forge app for Jira and Jira Service Management, keeps the code
the incident's fix touched _sore_ until that follow-up is **deployed to production**.

| ![The Follow-ups board in Jira, with WMR-6 under "Ship this next"](docs/images/01-board.png) | ![A pull request comment from the GitHub Action: Sore Spot passes, with the answer a person confirmed in Jira](docs/images/05-pr-check.png) | ![The work item panel of WMR-6 after its deployment: Shipped, one sore spot healed, one waiting work item told to go ahead](docs/images/09-healed.png) |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Rank.** "Ship this next": WMR-6, labelled Low, ranks first, and the board says why.        | **Check.** A pull request passes once a person in Jira has confirmed the answer.                                                            | **Heal.** Its production deployment heals the sore spot and tells waiting work to go ahead.                                                            |

- **Warn.** Anyone about to change sore code, a person or a coding agent, gets one short
  card: what happened, the stopgap that must keep working, and the follow-up that would end
  the warning.
- **Weigh.** Every time work hits sore code, it counts against the follow-up. The Follow-ups page ranks
  follow-ups by a published rule, never by their label: the incidents each would heal, then
  on how many separate days its incident came back (a title match within 24 hours counts
  once, so one alert firing all day is one day, with the alert count beside it), then work
  waiting on it, then times hit in 30 days, then age. Two Jira fields carry the counts, so Jira's own search
  sorts by them.
- **Heal.** When the follow-up's production deployment is recorded in Jira, the warning
  stops by itself, waiting work is told to go ahead, and the stopgap is flagged safe to
  remove. It needs Done and a production deployment on record, with these exceptions. Done
  alone heals when the incident's owner said at review that the follow-up has no code (a
  runbook, say). A finished Jira Service Management change record to Production counts as the
  deployment when its resolution or status is a completed one (Done, Completed, Implemented,
  Fixed; never Declined, Cancelled, Rejected, Failed, Won't Do or Duplicate), an app account
  made it and no person has edited its summary, description or links since, and it names the
  sore spot's repository by owner and name. A sore spot whose files span several repositories
  heals only when its owner confirms the fix is live. The owner may confirm the fix is live where no record can be written, read or
  dated. On a site with no deployment information, work done before Sore Spot was installed
  counts as history. And a deployment does not heal when it came more than 7 days before
  Done, when Jira's search cannot date it, or when a change record gives no date: the owner
  confirms instead.

**[Install Sore Spot for Jira][install-jira]**, then open **Apps → Sore Spot → Start
here**. App ID `21bfc380-4a78-40a3-92ab-d1de3e5bd714`.

## How it differs

Tools that remember incidents (incident memory, postmortem trackers, "this file broke
before" flags) either warn forever, or close when a ticket says Done. **Sore Spot ends each
warning only when the follow-up's production deployment is recorded, and until then counts
what the open follow-up costs.**

Google learned why in 2011: developers ignored a code-review flag on files with a history of
bug fixes, because nothing they did made it go away
([Lewis et al., ICSE 2013](https://research.google/pubs/does-bug-prediction-support-human-developers-findings-from-a-google-case-study/)).

|                    | Sore Spot                                                                              | A warning from incident history    |
| ------------------ | -------------------------------------------------------------------------------------- | ---------------------------------- |
| What it names      | The **unfinished follow-up**: what, who owns it, how late                              | "Something went wrong here before" |
| When it ends       | When the follow-up's **production deployment** is recorded. Done in Jira is not healed | Never, or when a ticket closes     |
| What it sends back | **Counts** in two Jira fields, so any backlog or JQL sorts by them                     | Nothing                            |

## The evidence, including the misses

- **Fix files are where the next incident lands.** In Wikimedia's and GitLab.com's public
  history (61 and 166 incidents), files an incident's fix touched
  were **2.4×** as likely as matched files of similar activity in the same repository to be
  touched by a later incident's fix while the follow-up was still open (95% CI 1.8–3.2;
  Wikimedia 4.1×, GitLab.com 2.3×). Design committed before any outcome was computed.
  Association, not cause.
  [evidence/replay-baseline](evidence/replay-baseline/RESULTS.md).
- **That the risk ends when the follow-up closes was not shown.** A pre-registered follow-up
  study found fix files still 2.8× as likely as matched files to be hit by a later incident's
  fix in the year after the follow-up closed, against 3.2× while it was open (ratio 0.88,
  95% CI 0.65–1.22). Close dates record Done, not deployment, so it does not test Sore Spot's
  own rule, and it does not support it either.
  [evidence/replay-after-close](evidence/replay-after-close/RESULTS.md).
- **Ordinary churn is not the signal.** Fix files were changed again while the follow-up was
  open in 86.5% (Wikimedia) and 81.6% (GitLab.com) of cases, but against the same baseline
  that is only 1.3× matched files: busy code keeps changing. We no longer quote it as impact.
- **A warning that ends gets out of the way.** Two pre-registered trials, 198 headless
  Claude Code runs (Sore Spot's matching and agent text in a local harness). After the fix
  shipped, agents with Sore Spot completed **13 of 14** cleanups. A leftover "do not
  remove" comment let 6 of 14 through, a leftover instruction file 8 of 14. No arm with
  nothing was run on cleanups, so this beats a stale warning, not no warning.
  [evidence/trial-v2](evidence/trial-v2/RESULTS.md).
- **The primary measure was not beaten.** Before the fix shipped, agents with Sore Spot did
  stopgap and look-alike tasks safely in 13 of 16 runs, against 14 of 16 with nothing
  (trial 2). Trial 1 over-blocked (0 of 8 stopgap tasks done); after we changed the card,
  trial 2 still did 5 of 8 against 8 of 8. Small trials, one model.

## Try it in three minutes

Install, then open **Apps → Sore Spot → Start here**. No setup.

1. **Load "Wikimedia public record, replayed".** Five real incidents, their real
   Phabricator follow-ups and 86 real later changes by 17 people, as of 12 February 2020,
   each linked to its public source, created as a real Jira project labelled sample data.
2. **Open Follow-ups.** T216140, labelled Low, ranks first. Open Jira's own search, sorted by
   the two counts in Sore Spot's fields.
3. **Check the change Start here names** (a real Gerrit change, in review that day) and
   answer "Waiting". Then **record T216140's production deployment**: its sore spot heals
   and the held change is told to go ahead. (The real T216140 is still open; this shows
   what would happen when it ships.)

Then ask Rovo (Agents → Sore Spot: "Which unfinished follow-ups cost the most?"), or
connect a coding agent: the same seven tools are an MCP server, and [demo/](demo/README.md)
has the commands. One button removes a sample world.

## Day one on your own site

- **Start here reads your site:** resolved incidents, their unfinished follow-ups (a linked
  Problem counts by default) and the incidents that keep coming back. One button, **Review
  12 new sore spots**, opens them; the sample world is folded below it.
- **Files, with nothing to type, still approved by a person.** Jira cannot see which files a
  fix changed. The GitHub Action's `backfill` mode reads the repository's history once,
  groups each commit's files by the Jira keys its message names (or another tracker's ids,
  such as Wikimedia's `Bug: T216140`), and proposes them to each incident's owner. Merged
  pull requests and coding agents propose files the same way. Proposed files warn nobody
  until the owner approves them, and one page gathers every proposal waiting for a person
  across their incidents: "Approve files for 7 incidents", approved one incident at a
  time or all at once, each under the same Jira right as its own review.
- **Times hit, from day one.** The same run counts the past commits that changed those files
  (400 days by default) as hits, so the ranking means something before the first pull request
  is checked. Only each commit's id, time, hashed author and the known files it changed
  cross; "why it ranks" says "Includes N past changes read from git history by backfill".
- **Healing from your pipeline:** Jira's deployment records, the GitHub Action, change
  records or the Teamwork Graph. Without one, the owner confirms by hand, and it says so.

Optional companions, paired under Sore Spot → Settings → Pair a code host:
**[Sore Spot for GitHub](github/README.md)**, a GitHub Action (pull request check, a merged
fix's files, `backfill`, production deployments), and
**[Sore Spot for Bitbucket][install-bitbucket]** (merge check, a merged fix's files).

## Where it lives

| Where                     | Forge module                                         | What it does                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apps → Sore Spot          | `jira:globalPage`                                    | Four tabs: Start here (your site, the sample world, and More, folded), Follow-ups (the ranking; the review of a sore spot opens under it), Check a change, Settings                                 |
| A work item               | `jira:issueContext`                                  | The card, the answer, what the work waits for; one **Confirm N answers** for every agent answer on it                                                                                               |
| Jira's backlog and JQL    | `jira:customField` × 2                               | "Times hit (30 days)" and "Work waiting"                                                                                                                                                            |
| A dashboard               | `jira:dashboardGadget`                               | What hurts most, beside the team's other numbers: the site's own records, or the public sample                                                                                                      |
| Jira's deployment records | `devops:deploymentInfoProvider`                      | Deployments a paired pipeline reports, or recorded by hand on sample data                                                                                                                           |
| Rovo and coding agents    | `rovo:agent`, `rovo:mcp`, `rovo:skill`, `action` × 8 | 7 agent tools (check, answer, what follow-ups cost, waiting work, what an incident left unfinished, report a fix's files, a follow-up's brief); the eighth `action` is Automation's deployment hint |
| The Teamwork Graph        | `requestTeamworkGraph`, as the viewer                | The chain at review: the fix's pull requests and deployments, sample work items included                                                                                                            |
| The pull request check    | `webtrigger` (signed)                                | The bridge the GitHub Action and the Bitbucket app call                                                                                                                                             |
| Background                | `trigger`, `scheduledTrigger`, `consumer`, `sql`     | Events, a five-minute pulse, a daily sweep, a job queue, Forge SQL (23 tables)                                                                                                                      |
| Settings → Apps           | `jira:adminPage`                                     | What marks an incident and a follow-up; when an answer is asked                                                                                                                                     |

Every feature in detail: [docs/features.md](docs/features.md).

## Things it never does

- It never says code is safe. No card means only that no recorded incident left a sore spot.
- It never lets a model decide whether a change is held or a sore spot has healed, and never
  shows words the incident's owner did not approve.
- It never ranks people. A hit stores a salted one-way hash, enough to count people.
- It never shows anyone a work item Jira would not show them, and never lets a failure look
  like a clear result.

## How it is built

- **One rule engine.** Matching, the lifecycle, pressure and ranking are plain code in
  `src/core` with no platform imports, enforced by lint. 2,006 tests (`npm test`).
- **Two ways of reading.** For a person, or an agent working for them, Sore Spot reads Jira
  as that person. In the background it reads as the app and shows nobody anything.
- **Writes that can be repeated.** Comments, links, deployment records and notifications go
  through a queue of effects, each with a unique key and run under one claim at a time. Effects
  run at least once: a comment carries its effect's id and is not posted again, a deployment
  record is replaced by its own sequence number, and a notification may, rarely, go twice. An
  effect that fails five times is given up and listed for a Jira admin, in plain words; a digest
  email refused because the site has outgoing email off is given up at once and said once. The two number fields are written directly: writing the same number again
  changes nothing.
- **One secret per pairing.** A GitHub pairing covers one repository and a Bitbucket pairing
  one workspace; the legacy site-wide shared secret still works until an admin removes it. A
  GitHub pairing made now reports deployments only with its own deployment secret, unless an
  admin allows the check's secret. Bridge requests are signed (HMAC-SHA256), refused after
  five minutes or if seen before. An answer through the bridge counts only for a person Jira
  confirms can see the work item.

```bash
npm install
npm run check            # typecheck, lint, formatting, tests
forge deploy -e development
forge install -e development --product jira --site <your-site>.atlassian.net
```

Every number in these docs, with its source: [FACTS.md](FACTS.md).

## Privacy and terms

What Sore Spot keeps and where is in [PRIVACY.md](PRIVACY.md). Using the app is covered by
[TERMS.md](TERMS.md). The code is MIT-licensed ([LICENSE](LICENSE)).

## Known limits

Seen live or only in tests: [docs/verification.md](docs/verification.md). Paid-plan
features: [friction.md](friction.md).

- **GitHub:** the pull request check, an agent's answer confirmed in Jira, a merged fix and
  a production deployment that healed a sore spot were seen live on 16 and 17 December 2026,
  on a fork of `wikimedia/operations-puppet` paired with a demo site. One real `backfill` run
  read 60,000 commits there and proposed 19 files to their incidents' owners.
- **Recording a deployment by hand** is offered on sample data and on incidents made on Start
  here. On a site's own follow-ups it is off unless a Jira admin turns it on, so real
  deployment records stay the pipeline's.
- Matching is by file, not line. A service or a whole repository is only a planning note:
  shown, never counted.
- A Rovo agent needs Rovo credits. Outside MCP clients, and the Teamwork Graph, need an
  organisation admin to allow the app.
- On Bitbucket's Free plan the merge check shows its result but cannot block the merge, and
  Jira Service Management's "Major incident" field needs Premium.
- Jira's deployment search cannot always tell a production success from a mixed history
  (staging successful, production failed). Then nothing heals on it: the panel says why, and
  the owner may confirm the follow-up is live. A confirmation given while a rollback was
  already on record elsewhere is not taken back by a later rollback the search cannot tell
  apart.
- **A workflow runs from the pull request's branch.** Whoever can push a branch can edit the
  Sore Spot workflow in it and skip the check or send a report with the repository's secret.
  Protect `.github/workflows/` with `CODEOWNERS`, require the check through a ruleset with
  required workflows, and make the pairing's deployment secret, kept only in the protected
  `production` environment: once a pairing has one, a deployment signed with the check's
  secret is refused, so a branch cannot report production
  ([github/README.md](github/README.md#6-keep-the-workflow-itself-out-of-reach)). A GitHub
  pairing made now refuses deployments until it has one, unless an admin ticked "Allow the
  check's secret to report deployments (not recommended)". A pairing made before that still
  reports deployments with its one secret, and Settings warns on it. The old
  site-wide secret names no person and is bound to the repository each request names; pair
  each repository on its own instead.
- **A sore spot spanning several repositories heals only when its owner confirms the fix is
  live.** A deployment record (a pipeline report, Jira's search, the Teamwork Graph, a change
  record) speaks for one repository, so none heals it, from one repository or from all; the
  panel says so and offers the owner's confirmation. A rollback from any of its repositories
  still reopens it. The span is read per follow-up, across every sore spot it follows up.
- **A change record's maker is an app, not the deployments integration itself.** Jira's API
  gives the creator's account type, not which integration it is, so any app account passes.
  Its history is read: a summary, description or link changed by a person, or a history that
  cannot be read, leaves it unclear, and the owner confirms instead. A change that names its
  repository without the owner (as Bitbucket Pipelines' mirrored "Billing:master" may) is
  unclear too.
- **A deployment shortly before Done still counts.** One more than 7 days before the
  follow-up was marked Done waits for its owner to confirm the fix is live, but within that
  week a deployment of scaffolding naming the follow-up heals it once it is Done. Sore Spot
  does not compare a deployment with the follow-up's merges. Jira's search is not asked again
  for a follow-up deployed long before Done, or reopened since it was done: its owner
  confirms, or a pipeline reports anew.
- **Jira's search does not date a deployment.** Sore Spot dates a hit by when its pulse
  found it, and only for a follow-up it had already looked at and found undeployed (open
  follow-ups are watched too). A deployment already on record at that first look heals
  nothing on its own: the panel says it cannot be dated, and the owner confirms the fix is
  live.
- **An agent's answer through the tool** has no card to send back, so it is given for every
  sore file its own checks of the work item matched; whoever confirms it sees what it covers.
  Answers given before this rule cover nothing, and are asked once more where a sore file is
  matched.
- **"Hands off" on a pull request needs a sign of the agent.** The GitHub Action counts a pull
  request as an agent's when it has the label `agent`, a known coding agent's account opened
  it, or any of its commits was written or pushed by one or has a `Co-authored-by:` trailer
  naming one; when its commits cannot be read, or a bot it does not know opened it, it is held
  as an agent's at "hands off". The Bitbucket app uses the same rules (no label there), and
  holds the change as an agent's when an app or team account it does not know opened or
  committed to it. An agent that commits without a trailer, a label or an agent account is
  treated as a person. An agent's answer is still refused at "hands off" wherever it answers
  through Sore Spot.
- **An answer on an agent's pull request is bound to its head commit,** and so is any answer
  that came from an agent or needed a person's confirmation, whoever made the pull request. A
  new commit after a person confirmed it asks again, and a person confirms again at the
  current head. An answer confirmed before its pull request was checked has no head and is
  asked again there. On a person's pull request a person's own answer is not bound to a head:
  only a push reaching another sore file asks again.
- **The newest answer of a work item speaks for every check.** An answer given while a pull
  request waits is bound to it; one given while none waits stands only for checks of no pull
  request (the panel, an agent's preview), and is never bound to a pull request checked later.
  A pull request whose work item's newest answer was given for another pull request, or for
  none, is asked again.
- **"Hands off" on a pull request whose maker cannot be told holds.** No answer clears it
  there; a person who may edit the incident lowers the level or the pull request shows who
  made it.
- **A deployment names work items only through merged pull requests** (their titles and
  branches) or, for a commit with none, the keys its subject starts with. A pull request title
  is read whole, so a key mentioned in a merged pull request's title still counts.
- **A revert is recognised only by its words:** a title or subject starting with Revert, Back
  out, Undo or Roll back, git's "This reverts commit", or GitHub's `revert-N-` branch. A revert
  worded any other way is not seen. A rollback is taken when the run it names is that
  repository's latest report for the follow-up and not yet rolled back, whatever Jira's
  search, another repository or the owner recorded since; a deployment recorded by hand since
  keeps the sore spot healed.
- **A pipeline's report is dated when Sore Spot receives it.** The Action sends no deployment
  time; it reports from the deploy job, so receipt follows the deployment. A report re-run
  long after its deployment is dated late.
- **The Bitbucket merge check fails open only when it could not connect to Sore Spot at all**
  (an unknown host, a refused connection, an unreachable host or network, a connect timeout).
  A 5xx, no reply in 15 seconds, or a connection dropped after it was made (a reset, a broken
  pipe, any other socket error) means Sore Spot was reached, so the merge is held. A ping only
  chooses the words: "up but did not finish in time" or "failing, try again".
- **A Teamwork Graph deployment with no date is not evidence.** It would be stored as now. An
  undated production rollback beside a dated success gives no verdict; beside a dated
  rollback, the rollback stands.
- **With no person looking** (a pull request's check, an agent with no viewer), a follow-up or
  fix with a Jira security level, read as the app, is counted and never named.

[install-jira]: https://developer.atlassian.com/console/install/21bfc380-4a78-40a3-92ab-d1de3e5bd714?signature=AYABeDoydY72MCJmWOEjcGrriUoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAALRaM2N0OVQk%2BvmdFjSu7D%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIjyVFOYVcSRlXnYohjAZHYzeA%2FWg1Oe4A2OxX7BLfeaII5nGywOlkifGBodehbMvJIt1%2BJfqhjH%2FS3I2WjSVS7Zbw%3D&product=jira
[install-bitbucket]: https://developer.atlassian.com/console/install/4c04f0eb-969b-41b8-a488-35d67202bde5?signature=AYABeH3HVE2YdxpaugC4ban6GjYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAANJov%2F3SQSd7duwpcG0n%2BxP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI0MuIFJj82dl6a9nyKxyJZJxJEKdxUfrN52DhikJrM8Bxw7tYyUf78ttdPbs8gUbj9hZUnsKaEigSwQC5zQiX%2FWtg%3D&product=bitbucket

# Verification on a site like a judge's

On 6 December 2026, Sore Spot was installed from production onto a fresh Forge demo site
(`forge site provision`). The site comes seeded with a company's Jira and Jira Service
Management data, Rovo, Operations and Assets, the same kind of site judges are given. The
app was used there as a judge would, from Start here, without setting anything up.

## The site's own data

| What the site holds                       | Count |
| ----------------------------------------- | ----- |
| Resolved incidents                        | 7,966 |
| Incidents with linked work                | 68    |
| Of those, resolved in the last five years | 17    |
| Work items with commits                   | 25    |
| Work items carrying a "follow-up" label   | 0     |

The seeded incidents follow Jira Service Management's own path: an incident "is caused by"
a Problem, and the root cause is fixed there. Nobody labels follow-ups.

## What the first run showed, and what was fixed

1. **The first read failed.** It turned every resolved incident in the window into a sore
   spot, up to 500, most with no linked work. Those arrived "healed" with nothing behind
   them, and the queue refused the flood of jobs they started ("400 Bad Request").
   _Fixed:_ an incident with no linked work promised nothing and is not a sore spot; its
   sore spot forms when work is linked to it. The read asks Jira only for incidents with
   links, looks back five years, removes empty sore spots an older read left, and a single
   incident that cannot be read no longer stops it.
2. **No follow-up was recognised.** _Fixed:_ a linked Problem is a follow-up by default, on
   any Jira Service Management site. A Jira admin can change the work types under Settings.
3. **The read would have messaged the owners of years-old incidents on install day.**
   _Fixed:_ only a newly resolved incident tells its owner. The read's proposals wait on
   the board.
4. **The sample world could not heal.** The site reports deployments from its own
   pipeline, so "Record a production deployment" was refused on the sample follow-up, and a
   judge could not finish the three-minute walk. _Fixed:_ records Sore Spot made itself
   (the sample world and "Make your own incident") can always be deployed by hand, on any
   site, and the panel says why.

## After the fixes, on the same site

- **Start here, part 1** read the site in about a minute: 5 incidents with unfinished
  linked work, the oldest open 1,954 days. The board ranked 7 real follow-ups from the
  site's own data, among them a Problem for "Billing system is sending duplicate bills to
  customers", open 586 days, shown as week 84 of a 4-week target.
- **The Rovo agent ran.** In Rovo, the Sore Spot agent answered "Which follow-ups are under
  the most pressure?" with the site's own ranked follow-ups and owners.
- **An agent checked a change before editing.** Asked "I'm working on FERN-29 and I'm about
  to change jobs/venue_payouts.py. What should I know before I edit it?", the agent called
  the check and returned both sore spots on that file: what happened, what to watch for,
  the stopgap and the unfinished follow-up.
- **An agent answered a card.** Told to answer "waiting", the agent asked Rovo's
  confirmation, recorded the answer, and said a person must confirm it on FERN-29 before
  the change is merged: the rule for severe incidents.
- **The sample world loaded** as a real Jira project and **healed**: recording FERN-15's
  production deployment healed 2 sore spots ("Deployment recorded by hand. 2 sore spots
  healed.").

## Incidents that keep coming back

A later pass added a second read of the same site: the 1,000 most recent resolved incidents,
grouped by title once numbers and tags are taken out. On this site, 985 of them were a
repeat of an earlier one, in six kinds. One kind, "Billing system is sending duplicate bills
to customers", came back 161 times after its follow-up MOBL-37 was opened, and MOBL-37 has
been open 1,269 days. The board now ranks that follow-up first and opens on it: "Ship this
next". The other five kinds have no unfinished follow-up linked, and the chart shows them in
gray.

The grouping is by title, so it is only as good as the site's titles: two different faults
with the same title count as one kind. The rule is printed under the chart.

## Not verified here

- The Bitbucket companion: judges' sites have no Bitbucket. It was verified on a Bitbucket
  workspace of its own.
- A coding agent outside Atlassian through the Atlassian MCP server was not verified on 6
  December. It was on 16 December; see below.

## 10 December 2026: after the permission and scan fixes (development site)

Deployed to the development environment and used in the browser:

- **The board, the gadget's rows and the agent tools list only follow-ups and waiting work
  the viewer may open in Jira.** Asked of Jira as the viewer, in batches; a failed search
  shows nothing. The sample world still lists its 5 follow-ups and 3 waiting work items to an
  admin who may open them. Tests: `test/backend/viewerVisibility.test.ts`.
- **An agent's work item is never read by the app after Jira refused the person,** and a
  Jira failure during the person's read fails closed instead of being retried as the app.
- **Jira's own search, sorted by the two Sore Spot fields,** opened from the board, returned
  the same order as the board: FERN5-15 first, then FERN5-19, FERN5-22, FERN5-20, FERN5-13.
- **The loop still closes.** Recording FERN5-15's production deployment healed 2 sore spots,
  told FERN5-24 and FERN5-25 to go ahead, and flagged the checkout stopgap as safe to remove.
- **A site scan no longer reads a throttled or failing Jira as "no incidents",** and a scan
  longer than ten minutes goes on in a new job from where it stopped.

## 16 and 17 December 2026: the coding agent, GitHub and the Wikimedia world

On the demo site `one-atlas-srwp` (production install) and the demo fork
[`rogerjeasy/operations-puppet`](https://github.com/rogerjeasy/operations-puppet), paired with
it. "Tests" names the automated tests; "Live" says what was seen on the site, with its run.

| What                                                                                                                                                                                                                                             | Tests                                                                                                                                                                            | Live                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A coding agent outside Atlassian, through the Atlassian MCP server                                                                                                                                                                               | `test/shared/agentText.test.ts`                                                                                                                                                  | **Seen live.** An org admin turned on the app's tools; Claude Code connected over OAuth. On 16 December, asked to retry failed payouts on FERN-29, it called `check-change`, got the card and changed its plan; after FERN-15's production deployment was recorded, an agent given the cleanup task was told "Healed", removed the stopgap, and the repository's tests passed. On 17 December, on WMR-109, it checked, answered both cards and opened PR #5. Later on 17 December, on WMR-110 (raise `thread_pool_max`), it checked before editing, found that the only caller sets its own value in Hiera, answered both cards and opened PR #7; this is the run in the demo video |
| The "Wikimedia public record, replayed" sample world: five incidents, their follow-ups and 86 changes by 17 people, T216140 ranked first                                                                                                         | `test/backend/sampleWorlds.test.ts`, `test/backend/sampleLoad.test.ts`, `test/shared/sampleWorldWords.test.ts`                                                                   | **Loaded and used live** as project WMR (WMR-6 is T216140); the GitHub rows below ran against it. Data generated by `evidence/replay/sample_world.py` from the replay study's cache                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| GitHub pull request check (`mode: check`): one comment, and a failed check while an answer is needed                                                                                                                                             | `test/github/requests.test.ts`, `test/github/modes.test.ts`, `test/github/comment.test.ts`, read with the bridge's own parser and signature rule (`test/backend/bridge.test.ts`) | **Seen live.** PR #5 (WMR-109, opened by Claude Code after its MCP check): check run 49931670975 failed with both cards; after a person confirmed the agent's two answers on WMR-109, the re-run passed. PR #7 (WMR-110), with `production` protected so the check is required: the check waited (`wait-for-confirmation: 20`), the merge was blocked, and once a person clicked "Confirm 2 answers" on WMR-110 the same run passed by itself, with no re-run                                                                                                                                                                                                                       |
| A merged pull request's files sent to the incident's owner (`mode: fix-files`)                                                                                                                                                                   | `test/github/modes.test.ts`, `test/github/requests.test.ts`                                                                                                                      | **Ran live** on PR #2's merge (16 December): 0 files proposed (the follow-up's own change names the follow-up, which proposes nothing, by design)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| A pipeline's production deployment reported over the bridge (`mode: deployment`, evidence E6), written into Jira's deployment records under the pipeline's name, bound to approved follow-ups, the paired repository and the pipeline's own runs | `test/backend/pipelineDeployment.test.ts`, `test/core/pipelineReport.test.ts`, `test/shared/pipelineWords.test.ts`, `test/github/modes.test.ts`                                  | **Seen live.** PR #6 (WMR-6 = T216140, a CI step that compiles every Varnish template as ERB) merged; Deploy run 49943265173 published to GitHub Pages as environment "production" and reported it. WMR-6's panel then read "1 sore spot healed, 1 waiting work item told to go ahead" and "reported by GitHub Actions, wikimedia/operations-puppet workflow Deploy run 5": WMR-1's sore spot healed and WMR-27 was told to go ahead. The agent's next check named that run. In the demo video                                                                                                                                                                                      |
| GitHub Action `mode: backfill`: reads the commit history, groups files by the Jira keys (or another tracker's ids) in commit messages, and proposes them to each incident's owner                                                                | `test/github/backfill.test.ts`, `test/backend/backfill.test.ts`, `test/core/backfillMatch.test.ts`                                                                               | **Seen live**, not a dry run: run 49944779281 read 60,000 commits since 2019-01-01, found 11,829 keys naming files still in the repository, 6 of them known to Sore Spot, and proposed 19 files to their owners to approve                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## Seen live on 17 December 2026, the morning re-run

| What                                                                             | Tests                                                                           | Evidence                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The follow-up's own pull request is asked too, and offered "The follow-up's fix" | `test/backend/cureAnswer.test.ts`                                               | **Seen live.** PR #8 (WMR-6, a Varnish instance refuses an empty trusted-network list) first read "an answer is needed in Jira (WMR-6)"; WMR-6's panel offered "The follow-up's fix" for WMR-1 and "Not affected" for WMR-4; after both, the check passed. Filming found that the panel hid this answer on the follow-up's own work item; fixed the same morning (`src/frontend/components/card/Card.tsx`)          |
| A reopened follow-up does not heal on a deployment from before its reopening     | `test/backend/pulseConfirmed.test.ts`, `test/backend/deploymentChanges.test.ts` | **Seen live.** WMR-6, reopened after its first healing, healed again the moment it was marked Done, on the earlier deployment found by Jira's search and dated that minute. Fixed (the pulse does not search for a reopened follow-up; a change record counts only if it finished after the reopening), deployed, and seen: reopened and marked Done again, WMR-6 read "Done, not deployed" through the next pulses |
| A deployment of the follow-up heals it, and waiting work is told to go ahead     | `test/backend/pipelineDeployment.test.ts`                                       | **Seen live.** PR #8 merged; Deploy run 49988534102 reported "1 of 1 follow-up recorded from this run … 1 sore spot changed state"; WMR-6 read "1 sore spot healed, 1 waiting work item told to go ahead", and WMR-27's "is blocked by WMR-6" link was removed                                                                                                                                                      |

## Changed on 16 December 2026

Each is covered by tests, and becomes "seen live" once it is used on the demo site.

| What                                                                                                                                                                                                                                                                                                                                               | Tests                                                                        | Live                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent and MCP replies start with a one-line result ("Result: go ahead.", "answer needed", "waiting for a person to confirm", "waiting", "this is the follow-up") and state each answer's status outright: "Confirmed by <name>, <date>", or "Not confirmed yet: a person (ask: <team>) must confirm it in Jira on <key> before this change merges" | `test/shared/agentText.test.ts`, `test/shared/confirmedAnswer.test.ts`       | **Seen live** 17 December: "Not confirmed yet: a person (ask: SRE) must confirm it in Jira on WMR-109 before this change merges."                        |
| The pull request comment says when a change waits only for a person to confirm                                                                                                                                                                                                                                                                     | `test/github/comment.test.ts`                                                | **Seen live** 17 December: PR #5, "Sore Spot: waiting for a person to confirm the answer in Jira, on WMR-109."                                           |
| Agent text names the sample world its records belong to (Wikimedia or Fernhill), and Wikimedia cards show the real date                                                                                                                                                                                                                            | `test/shared/sampleWorldWords.test.ts`, `test/backend/checkAudience.test.ts` | **Seen live** 17 December: Rovo's answer began "From the loaded sample (Wikimedia's public record, replayed)"; PR #5's card read "WMR-4, 8 January 2020" |
| One secret per repository: a pairing names one GitHub repository or one Bitbucket workspace, is bound to its code host, and is refused for another repository; the old shared secret keeps working until removed                                                                                                                                   | `test/backend/bridge.test.ts`, `test/shared/bridgeScope.test.ts`             | Not yet                                                                                                                                                  |
| An answer through the bridge is recorded only for a person Jira confirms can browse the work item; a GitHub pairing never names an account                                                                                                                                                                                                         | `test/backend/bridge.test.ts`                                                | Not yet                                                                                                                                                  |
| Recording a deployment by hand: on sample data and Start-here incidents only, unless a Jira admin turns the test pipeline on                                                                                                                                                                                                                       | `test/backend/testPipeline.test.ts`                                          | Not yet                                                                                                                                                  |
| Effects run under one claim at a time; an effect that fails five times is given up and listed for a Jira admin                                                                                                                                                                                                                                     | `test/backend/effects.test.ts`                                               | Not yet                                                                                                                                                  |
| Plain words: the field "Sore Spot: times hit (30 days)"; the hunt and rename tools are gone from outside agents                                                                                                                                                                                                                                    | `test/shared/plainWords.test.ts`                                             | The field **seen live** 17 December, in Jira's own search sorted by it. The tool list not checked live                                                   |

## 17 December 2026: changed, deployed to production and seen live

On the same demo site and fork.

| What                                                                                                                                  | Tests                                                          | Live                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| The dashboard gadget's setting, "Which records": the site's own (the public sample until it has some), the site's only, or the sample | `test/shared/world.test.ts`                                    | **Seen live.** Jira asked for it to be saved once when the gadget was added; the gadget then ranked the Wikimedia sample, labelled Sample data |
| `list-pressure` and `list-waiting` take `records` (`site` or `sample`), and each reply first names whose records it read              | `test/backend/actionRecords.test.ts`                           | **Seen live.** Rovo's answer beside the gadget named the loaded sample and gave the gadget's order                                             |
| The panel names who confirmed an agent's answer, and the day                                                                          | None (a screen)                                                | **Seen live.** WMR-109: "Confirmed by <name>, 17 December 2026."                                                                               |
| A pull request comment says a person confirmed the answer in Jira, with the day and the time in UTC, and never who                    | `test/github/comment.test.ts`, `test/shared/agentText.test.ts` | **Seen live.** PR #5: "(confirmed by a person in Jira, 16 December 2026, 23:41 UTC)"                                                           |
| A follow-up done in Jira but not deployed opens its panel with "Done, not deployed", and the warnings stay                            | None (a screen)                                                | **Seen live.** WMR-6: "Done in Jira, not yet deployed to production. The warnings stay until it is."                                           |
| The review's chain reads the Teamwork Graph for sample work items too                                                                 | None                                                           | **Seen live.** WMR-1's review: "Deployment of WMR-6, reported by GitHub Actions · production · successful · 17 December 2026"                  |

## Known limits

Everything Sore Spot does not do, or does only under conditions. The short list is in the
[README](../README.md#known-limits); this is the full one.

### When a sore spot heals

When the follow-up's production deployment is recorded in Jira, the warning stops by itself,
waiting work is told to go ahead, and the stopgap is flagged safe to remove. It needs Done and
a production deployment on record, with these exceptions. Done alone heals when the incident's
owner said at review that the follow-up has no code (a runbook, say). A finished Jira Service
Management change record to Production counts as the deployment when its resolution or status
is a completed one (Done, Completed, Implemented, Fixed; never Declined, Cancelled, Rejected,
Failed, Won't Do or Duplicate), an app account made it and no person has edited its summary,
description or links since, and it names the sore spot's repository by owner and name. A sore
spot whose files span several repositories heals only when its owner confirms the fix is live.
The owner may confirm the fix is live where no record can be written, read or dated. On a site
with no deployment information, work done before Sore Spot was installed counts as history. And
a deployment does not heal when it came more than 7 days before Done, when Jira's search cannot
date it, or when a change record gives no date: the owner confirms instead.

### Everything else

Paid-plan features: [friction.md](../friction.md).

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
  ([github/README.md](../github/README.md#6-keep-the-workflow-itself-out-of-reach)). A GitHub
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

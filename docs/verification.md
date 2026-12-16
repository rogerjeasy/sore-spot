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
   any Jira Service Management site. A Jira admin can change the work types under Rules.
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

## 16 December 2026: the coding agent, GitHub and the Wikimedia world

On the demo site `one-atlas-srwp` (production install) and the demo fork
[`rogerjeasy/operations-puppet`](https://github.com/rogerjeasy/operations-puppet), paired with
it. "Tests" names the automated tests; "Live" says what was seen on the site, with its run.

| What | Tests | Live |
| --- | --- | --- |
| A coding agent outside Atlassian, through the Atlassian MCP server | `test/shared/agentText.test.ts` | **Seen live.** An org admin turned on the app's tools; Claude Code connected over OAuth. Asked to retry failed payouts on FERN-29, it called `check-change`, got the card and changed its plan. After FERN-15's production deployment was recorded, an agent given the cleanup task was told "Healed", removed the stopgap, and the repository's tests passed. Filmed for the demo video |
| The "Wikimedia public record, replayed" sample world: five incidents, their follow-ups and 86 changes by 17 people, T216140 ranked first | `test/backend/sampleWorlds.test.ts`, `test/backend/sampleLoad.test.ts`, `test/shared/sampleWorldWords.test.ts` | **Loaded and used live** as project WIKIR (WIKIR-6 is T216140); the GitHub rows below ran against it. Data generated by `evidence/replay/sample_world.py` from the replay study's cache |
| GitHub pull request check (`mode: check`): one comment, and a failed check while an answer is needed | `test/github/requests.test.ts`, `test/github/modes.test.ts`, `test/github/comment.test.ts`, read with the bridge's own parser and signature rule (`test/backend/bridge.test.ts`) | **Seen live.** PR #4 (WIKIR-109, opened by Claude Code after its MCP check): check run 49895486511 failed with both cards and "Answer in Jira"; after a named person confirmed the agent's two answers on WIKIR-109, the re-run passed |
| A merged pull request's files sent to the incident's owner (`mode: fix-files`) | `test/github/modes.test.ts`, `test/github/requests.test.ts` | **Ran live** on PR #2's merge: 0 files proposed (the follow-up's own change names the follow-up, which proposes nothing, by design) |
| A pipeline's production deployment reported over the bridge (`mode: deployment`, evidence E6), written into Jira's deployment records under the pipeline's name, bound to approved follow-ups, the paired repository and the pipeline's own runs | `test/backend/pipelineDeployment.test.ts`, `test/core/pipelineReport.test.ts`, `test/shared/pipelineWords.test.ts`, `test/github/modes.test.ts` | **Seen live.** PR #2 (WIKIR-6 = T216140, a CI check on the Varnish manifests): the check said it is the follow-up that heals; merged; Deploy run 49901445711 published to GitHub Pages as environment "production" and logged "1 of 1 follow-up recorded from this run … 1 sore spot changed state". WIKIR-6's panel then read "1 sore spot healed … reported by GitHub Actions, wikimedia/operations-puppet workflow Deploy run 2", and the agent's next check said the varnish sore spot healed and named that run. In the demo video |

## Changed on 16 December 2026, verified in tests

These were changed after the live runs above. Each is covered by tests; each becomes "seen
live" once the version that has it is deployed to production and used on the demo site.

| What | Tests | Live |
| --- | --- | --- |
| Agent and MCP replies start with a one-line result ("Result: go ahead.", "answer needed", "waiting for a person to confirm", "waiting", "this is the follow-up") and state each answer's status outright: "Confirmed by <name>, <date>", or "Not confirmed yet: a person (ask: <team>) must confirm it in Jira on <key> before this change merges" | `test/shared/agentText.test.ts`, `test/shared/confirmedAnswer.test.ts` | Not yet |
| The pull request comment says when a change waits only for a person to confirm | `test/github/comment.test.ts` | Not yet |
| Agent text names the sample world its records belong to (Wikimedia or Fernhill), and Wikimedia cards show the real date | `test/shared/sampleWorldWords.test.ts`, `test/backend/checkAudience.test.ts` | Not yet |
| One secret per repository: a pairing names one GitHub repository or one Bitbucket workspace, is bound to its code host, and is refused for another repository; the old shared secret keeps working until removed | `test/backend/bridge.test.ts`, `test/shared/bridgeScope.test.ts` | Not yet |
| An answer through the bridge is recorded only for a person Jira confirms can browse the work item; a GitHub pairing never names an account | `test/backend/bridge.test.ts` | Not yet |
| GitHub Action `mode: backfill`: reads the commit history, groups files by the Jira keys (or another tracker's ids) in commit messages, and proposes them to each incident's owner | `test/github/backfill.test.ts`, `test/backend/backfill.test.ts`, `test/core/backfillMatch.test.ts` | Not yet run on a live repository |
| Recording a deployment by hand: on sample data and Start-here incidents only, unless a Jira admin turns the test pipeline on | `test/backend/testPipeline.test.ts` | Not yet |
| Effects run under one claim at a time; an effect that fails five times is given up and listed for a Jira admin | `test/backend/effects.test.ts` | Not yet |
| Plain words: the field "Sore Spot: times hit (30 days)"; the hunt and rename tools are gone from outside agents | `test/shared/plainWords.test.ts` | Not yet |

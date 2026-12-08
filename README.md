# Sore Spot

**An incident is not over when service is restored. It is over when the follow-up ships.**

Sore Spot is a Forge app for Jira. After an incident is resolved, the code it touched stays
_sore_ until the promised follow-up is done and deployed. While it is sore, anyone about to
change that code, a person or a coding agent, is told what happened there, what to watch
for, and what is still unfinished. Every time that happens it is counted, so the follow-up
that hurts most rises to the top of the backlog by itself. When the follow-up ships, the
sore spot heals and everything that was waiting is told to go ahead.

It runs entirely on Forge. Nothing leaves Atlassian.

## Measured, with the misses

- **On real history:** Wikimedia publishes its incidents, their follow-up tasks and the code
  changes that fixed them. Across 61 incidents (2019–2025) and 133 follow-ups, the files the
  fix changed were changed again while the follow-up was still open in **86.5%** of cases, a
  median of 4 changes by 3 different people. For follow-ups open over 60 days: **98.8%**, a
  median of 13 changes by 5 people. [evidence/replay](evidence/replay/RESULTS.md), one command
  to reproduce.
- **On coding agents, first trial:** 104 pre-registered runs in four arms. Sore Spot failed in
  a way we had not predicted: agents with it stopped safe work (0 of 8 stopgap tasks done),
  even on a note that asked nothing. After the fix shipped they finished 8 of 8 cleanups,
  against 6 of 8 for agents held back by an old comment or note.
  [evidence/trial](evidence/trial/RESULTS.md). The card and the agent skill were changed
  because of it.
- **Second trial, after the change:** 94 pre-registered runs, with hazards that cannot be
  read from the code. After the fix shipped, agents with Sore Spot finished **6 of 6**
  cleanups; a leftover "do not remove" comment blocked **all 6**, a leftover instruction note
  **4**. Sore Spot brought no incident back (the agent with nothing brought back 2 of 8 in
  files where no incident had happened). It no longer stops on notes (4 of 4 went ahead), and
  answered "waiting" 2 times in 8 instead of 6. The miss: on the incident's own files, where
  the agent was already careful, it added cost and no safety, and it still holds back when the
  safe change must edit the stopgap's own line. [evidence/trial-v2](evidence/trial-v2/RESULTS.md).

## Install

- **[Install Sore Spot for Jira](https://developer.atlassian.com/console/install/21bfc380-4a78-40a3-92ab-d1de3e5bd714?signature=AYABeDoydY72MCJmWOEjcGrriUoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAALRaM2N0OVQk%2BvmdFjSu7D%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIjyVFOYVcSRlXnYohjAZHYzeA%2FWg1Oe4A2OxX7BLfeaII5nGywOlkifGBodehbMvJIt1%2BJfqhjH%2FS3I2WjSVS7Zbw%3D&product=jira)** on a Jira site, with Jira Service Management if
  the site has it. Then open **Apps → Sore Spot → Start here**.
- **[Install Sore Spot for Bitbucket](https://developer.atlassian.com/console/install/4c04f0eb-969b-41b8-a488-35d67202bde5?signature=AYABeH3HVE2YdxpaugC4ban6GjYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAANJov%2F3SQSd7duwpcG0n%2BxP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI0MuIFJj82dl6a9nyKxyJZJxJEKdxUfrN52DhikJrM8Bxw7tYyUf78ttdPbs8gUbj9hZUnsKaEigSwQC5zQiX%2FWtg%3D&product=bitbucket)**, optional: the pull request check and the
  fix's files from merged pull requests. Pair it with the Jira app under the Bitbucket
  app's settings, using the address and secret from Sore Spot's Rules page in Jira.

## The loop

| Step      | What happens                                                                                                                                                                                                          |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Warn**  | A change that touches a sore file gets a card: the incident, what to watch for, the stopgap, what is still open. After a severe incident the card asks for one of three answers: not affected, plan changed, waiting. |
| **Weigh** | Each run-in, each changed plan, each piece of waiting work and each incident that came back is counted against the follow-up. The board ranks follow-ups by a published rule. No score, and no model.                 |
| **Heal**  | When every follow-up is done, and deployed if it has code, the sore spot heals. Cards stop. Work that was waiting gets a comment in Jira and its blocking link is removed. The stopgap is flagged as safe to remove.  |

A sore spot has three states: **○ proposed** (read from the records, shown to nobody as a
warning until the incident's owner approves the words), **● open**, **✓ healed**.

## Try it in three minutes

Open **Apps → Sore Spot → Start here**.

1. **What we found on your site.** Sore Spot reads the site's resolved incidents of the last
   five years and the work linked to them. On a Jira Service Management site, a Problem
   linked to an incident is its follow-up, so nothing needs labelling first. Nothing here is
   sample data.

   It also reads the 1,000 most recent resolved incidents and finds the ones that **keep
   coming back**: incidents whose titles read the same once ticket numbers and tool tags are
   taken out. Each kind is matched to its unfinished follow-up, and the page says it plainly,
   for example "Billing system is sending duplicate bills to customers came back 161 times
   after MOBL-37 was opened to stop it." Each viewer sees only incidents they may open in
   Jira.

2. **See it work in three minutes.** One button creates _Fernhill Tickets_, an invented
   company, as a real Jira project: seven incidents, their follow-ups, and five weeks of
   work that ran into them. Then:
   - open the board: the first row has been open for months, is labelled Low, and has
     work waiting for it;
   - check a change against a file where no incident ever happened, and answer "Waiting";
   - record a production deployment on the first follow-up: two sore spots heal, and the
     waiting work is told to go ahead.

   Each step is marked done when the records say it happened, and the page says when the
   whole loop is walked. Then the same questions can be asked of the Sore Spot agent in
   Rovo (Ask Rovo → Agents → Sore Spot), with prompts ready to copy that use the keys Jira
   gave the sample records. One button removes it all. The sample project goes to Jira's
   trash.

   Loading and removing the sample world, and reading the site again, need a Jira admin;
   anyone else is told so instead of shown the button. If a load stops halfway, the project
   and records already made are kept, and "Try again" picks up where it stopped.

3. **Make your own incident.** Two lines of text become three real work items. From there
   everything is the ordinary path: review, check, heal, with the next step always the one
   primary button.

Sample and real records never mix in a count, and every sample screen says "Sample data".

[docs/verification.md](docs/verification.md) records a run on a freshly provisioned demo site
with seeded data, like a judge's: what it found, what the Rovo agent did, and what was fixed.

## Where it shows up in Jira

| Place                         | Forge module                                     | What it is for                                                                                        |
| ----------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Apps → Sore Spot              | `jira:globalPage`                                | Start here, the board, Check a change, the review of a sore spot, a follow-up's pressure, Rules       |
| A work item's side panel      | `jira:issueContext`                              | The cards for this work, its answer, what it waits for. Only on marked work items; a lozenge says why |
| Two number fields             | `jira:customField`                               | "Run into (30 days)" and "Work waiting", to sort by pressure. Empty on linked incidents and alerts    |
| A Jira dashboard              | `jira:dashboardGadget`                           | "What hurts most": the board's first rows and the published rule, beside the team's other numbers     |
| Jira's own deployment records | `devops:deploymentInfoProvider`                  | The test pipeline, for sites where no pipeline reports to Jira yet                                    |
| Rovo                          | `rovo:agent`, `action` × 10                      | "Which follow-ups are under the most pressure?", "I am about to change a file. What should I know?"   |
| Outside coding agents         | `rovo:mcp`, `rovo:skill`                         | The same ten tools, and a skill that tells an agent to check before it edits                          |
| Automation                    | `automation:actionProvider`, `action`            | "Tell Sore Spot a deployment succeeded": a hint that makes the pulse look at one work item now        |
| Forge's model                 | `llm`                                            | An optional first draft of a card's words, which the owner adopts or ignores                          |
| Teamwork Graph                | `requestTeamworkGraph`, as the viewer            | The chain at review: pull requests and deployments of the fix and follow-ups, kept as a dated copy    |
| Settings → Apps               | `jira:adminPage`                                 | How this site marks incidents and follow-ups, when an answer is asked, how far an agent may go alone  |
| The pull request check        | `webtrigger` (signed), plus the `bitbucket/` app | A Bitbucket merge check and pull request card that ask the same check, through a paired bridge        |
| Background                    | `trigger`, `scheduledTrigger`, `consumer`, `sql` | Events, a five-minute pulse, a daily sweep, an optional weekly summary, a job queue, Forge SQL        |

## What a person sees, and what an agent is told

"Check a change" shows one check twice: the card a person sees, and word for word the text
a coding agent receives for the same files. They are built from the same result, so they
cannot drift apart.

An agent can read a card and answer it. After a severe incident its answer stays
**unconfirmed** until a named person stands behind it. Both limits are set by a Jira admin
under Rules, and both lift by themselves when the sore spot heals.

## When the follow-up ships

The follow-up's panel says what its shipping changed: which sore spots healed, which work
was told to go ahead, and which stopgaps may now go. A stopgap is listed as safe to remove,
on the panel and above the board's history, with one button that opens the cleanup task
beside the follow-up. That is a named decision, made once. The task is deliberately not
linked to the incident: an open work item linked to an incident would be proposed as one of
its follow-ups, and reopen what just healed.

## Did the cure hold?

Every open follow-up carries a target. Atlassian's incident handbook gives priority actions
an SLO of four or eight weeks: four after a severe incident, eight otherwise. The board
shows "Week 25 of 4" beside each one, and a Jira admin can change both numbers under Rules.

When a sore spot heals, it gets a **healing receipt**: how long the promise took against the
target, how many times work ran into it while it was open, how many plans changed, and how
much waiting work was told to go ahead. Every line is a count from the records.

Then Sore Spot keeps watching. If a later incident hurts the same code, the earlier sore
spot is marked **did not hold**: on its receipt, on the Repeats tab, and on the new card,
which tells a person and an agent alike that the last cure failed here. A cure that goes 30
days with no new incident on its code counts as **held**. The board charts follow-up debt
week by week for the last year, and counts how many cures held. All of it is read from
incident dates and healings, so a site sees its own history on the day it installs. Nothing
is estimated.

The sample world includes one re-injury: the search index rebuild healed in April and was
hurt again in September.

## Which files did the fix change?

Jira cannot see it. The incident's owner names the files at review, or a coding agent that
has the repository reports them with `report-fix-files`. Reported files arrive as proposed
places: they warn nobody until the owner approves them. The owner is told on the incident in
one comment, the board flags the sore spot, and the review lists who reported each file.
Reporting needs the right to comment on the incident, and only plain paths are accepted.

Where the Bitbucket companion is paired, the files also arrive by themselves. When a pull
request is merged and its title or branch names the incident, or the work item that is its
fix, its changed files are proposed the same way, renamed files under their new path. A
follow-up is the cure, not the fix, so naming one proposes nothing, and a healed sore spot
takes nothing. The review says "From pull request #12 in acme/payments", and the owner
approves them like any reported file, or at once with "Approve all from pull request #12",
under their own name. A
pull request of more than 50 files proposes nothing; the comment says to name them at review.

Where Jira Service Management mirrors Bitbucket Pipelines deployments as "[System] Change"
work items, linked to the work they deployed through the "Deployments" link type, the
repository each one names is proposed too: `repository: Billing`, a whole repository with no
file, "From Deployment 14 of Billing:master, ITO-181". The owner approves or turns it down.
Approved, a change in that repository gets a planning note, **matched by repository only**:
shown, never counted, like a service. Naming the files is what makes it count.

## Beyond the loop

Four of these are marked _(Extras)_: they are off until a Jira admin switches on Extras
under Rules, so a new site sees only the loop. A decision already recorded stays visible
either way.

- **Accepted and retired** _(Extras)_. A follow-up closed without being done can have its risk accepted
  until a review date, by a named person with a reason; on that date the sore spot opens
  again. A sore spot whose code is gone is retired, silent for good, kept in the history.
- **Repeats.** A new incident on an earlier sore spot's footprint is listed with the earlier
  answers, on the board's Repeats tab.
- **Needs a look.** Places every recent change answered "not affected" (noisy), files no
  check has met for 90 days, and, for a Jira admin, changes in Jira that keep failing.
- **The hunt** _(Extras)_. The owner asks; a coding agent with the repository takes the brief, searches
  for the same cause, and reports places, which wait for the owner's approval.
- **Handing a follow-up to an agent.** From the follow-up's panel: assigned, with a cure
  brief as a comment. An agent assigned sore work is told once what it must not undo.
- **The proof** _(Extras)_. The test that shows a cure works keeps a quiet note after healing.
- **Renamed files** _(Extras)_. An agent reports a rename; the owner confirms; the new path matches as
  well as the old one, never instead.
- **Evidence.** Jira's deployment search, the Teamwork Graph read as a person, the
  test pipeline, a change record, and, as the last resort where no record can be written or
  read, an owner's confirmation. A healing always says which of these it rests on.
- **Change records** (E5). A done follow-up linked through "Deployments" to a finished
  change whose environment is Production counts as deployed: "Deployed to Production by
  change ITO-181 (Deployment 14 of Billing:master)". A change to Test or Staging does not,
  and the panel says so: "Deployed to Test by ITO-179; not yet to Production". Done in Jira
  is not healed. A pipeline's or the graph's record is never overwritten by one, and where a
  change record was read, the owner's confirmation is not offered.
- **Once approved,** changing which work counts as a follow-up, or removing a place, needs a
  reason that is kept with a name. Waiting work that is done, closed or deleted leaves the
  list by itself, and waiting work older than 30 days is flagged stale.

Start here lists what is switched off on the site, and what Sore Spot does instead.

## The pull request check

A second Forge app, in `bitbucket/`, checks each pull request with the same check as every
other surface. It reads the pull request's changed paths and renames from Bitbucket, finds
the Jira work item in the title or branch, and asks Sore Spot through one address:

- **Four results:** clear and a note pass; "answer needed" and "waiting" hold the merge;
  "this is the cure" passes and says so. A person answers on the pull request's Sore Spot
  card, as themselves, and the check reads the new result.
- **One trust rule:** the address accepts four kinds of request only: a ping, a check, an
  answer, and the files of a merged pull request. Each is signed with HMAC-SHA256 over a
  timestamp and the body, and refused if older than five minutes.
  A Jira admin pairs under Rules; the secret is shown once and kept encrypted. Pairing again
  replaces it.
- **No viewer crosses the bridge,** so every limited sore spot takes its restricted form.
- **It fails open and says so.** When Sore Spot cannot be reached, the merge is not held,
  and the check says nothing was checked.
- **Renames** in a pull request are reported as proposals for the owner, like any other.
- **A merged pull request** that names an incident, or its fix, sends the files it changed.
  They are proposals too, and an unpaired workspace sends nothing.

The cost, decided on purpose: a public address means the Jira app is not eligible for
"Runs on Atlassian". A check holds a merge only where the repository makes it required.

## Things it never does

- It never says code is safe. No card means only that no recorded incident left a sore spot.
- It never ranks people or teams, and keeps no list of who ran into a sore spot. A touch
  stores a one-way hash, salted per site: enough to count distinct people, never to list them.
- It never shows words nobody approved. A proposed sore spot is a quiet note.
- It never shows a restricted incident to someone who cannot read it in Jira. They see that
  a sore spot exists, and which team to ask.
- It never lets a failure look like a clear result.

## How it is built

```
src/
  core/        Plain rules: matching, pressure, ranking, thresholds, lifecycle. No platform imports.
  shared/      The contract both sides share: views, the API, words, formatting. No @forge/*.
  backend/
    jira/      The one door to Jira's REST interface. Every caller says "as app" or "as user".
    store/     Forge SQL: catalogue (sore spots, places, work items), ledger (touches, answers,
               waiting, evidence), schema and migrations.
    services/  Use cases: check, answers, pressure, board, review, healing, sweep, test pipeline.
    writer/    The few changes Sore Spot makes in Jira, as re-runnable effects.
    sample/    The Fernhill Tickets world, its loader and its remover.
    surfaces/  Entry points: resolvers, agent actions, triggers, the job consumer.
  frontend/    UI Kit: app pages, the work item panel, the admin page, shared components.
skills/        The skill an outside coding agent loads.
bitbucket/     The pull request check: its own manifest, the merge check, the card, pairing.
               It shares src/shared/bridge (the protocol and the signature) with the Jira app.
manifest.yml   Every module, function and scope.
```

A few choices worth knowing:

- **Pressure is computed, never stored.** Counts come from ledger rows when someone looks.
  The two Jira fields are copies; the panel is the source.
- **One typed contract.** `shared/api.ts` names every screen call, its payload and its
  result. The resolver and the frontend are both typed from it.
- **Two ways of reading.** For a person on a screen, Sore Spot reads Jira as that person, so
  Jira's own permissions apply. In the background it reads as the app, and shows nothing.
- **Effects can be run again.** Healing writes comments and removes links through effects
  that are safe to repeat, and every unchanged evaluation of a healed sore spot finishes
  what an earlier run left undone.
- **A missed event is caught the next day.** The daily sweep evaluates every living sore
  spot again, and the site's healed ones too: those healed in the last 180 days, and older
  ones whose follow-ups changed since, at most 200 a day. A follow-up reopened without an
  event still reopens its sore spot.
- **The layers are enforced.** ESLint forbids `core` from importing the platform, `shared`
  from importing `@forge/*`, and the frontend from importing the backend. It also caps file
  length (220 lines), function length (60), parameters (4) and complexity (12).

## Running it

```bash
npm install
npm run check            # typecheck, lint, formatting, and the tests
forge lint               # the manifest
forge deploy -e development
forge install -e development --product jira --site <your-site>.atlassian.net

cd bitbucket && npm install   # the pull request check, a second app
forge register "Sore Spot for Bitbucket"
forge deploy -e development
forge install -e development --product bitbucket --site https://bitbucket.org/<workspace>
```

To pair: in Jira, Sore Spot, Rules, choose "Pair with Bitbucket". In Bitbucket, open
Workspace settings, Forge apps, Sore Spot for Bitbucket, and paste the address and secret.
Then turn on custom merge checks for the workspace and add "Sore Spot" to a repository's
custom merge checks. `npm run check` at the top covers both apps.

Tests: over 450 vitest tests in `test/` (`npm test` runs them alone): the plain rules in `core/`,
the shared words and bridge protocol, and the backend's access checks, retries, resumable
sample load and sweep bounds, with Jira and Forge SQL mocked. Nothing in them calls a site.

While the companion is a development app, Bitbucket shows its pages only to the app's owner,
who must also be a workspace admin: Bitbucket asks each person to allow the app first, and
only the owner may allow an app in development. The merge check itself runs for everyone.

The app asks for these scopes: `read:jira-work`, `write:jira-work`, `read:jira-user`,
`manage:jira-configuration`, `manage:jira-project`, `storage:app`,
`read:deployment-info:jira`, `write:deployment-info:jira`, `send:notification:jira`, and the
Teamwork Graph's `read:graph:issue:jira`, `read:graph:deployment:external` and
`read:graph:pull-request:external`. `manage:jira-project` exists only so that the sample
world and "Make your own incident" can create a project and a component. A new scope, or the
`llm` module, is a major version: deploy with `--approve MAJOR_VERSION_RULE`, then
`forge install --upgrade`. So is the bridge's web trigger.

The companion asks for `read:pullrequest:bitbucket`, `read:repository:bitbucket`,
`read:workspace:bitbucket` and `storage:app`, and may fetch only Forge's web trigger hosts.

## Known limits

Features that need a paid plan or paid usage, and what Sore Spot does without them, are in
[friction.md](friction.md).

- Jira cannot see which files a fix changed, so the incident's owner names them at review.
- A service on a card is a Jira component. A match on a service alone is a planning note:
  it is shown, and it is not counted.
- A repository read from a change record is a whole repository: a match on it alone is a
  planning note too. A pipeline names a repository by its name ("Billing"), so it matches
  `acme/billing` by that name. Change records are read in the background when a sore spot is
  evaluated, on the review as the person looking, and every five minutes for work a change
  left short of production.
- The deployment evidence comes from Jira's deployment records. Where no pipeline reports
  to Jira, the test pipeline records a deployment by hand, and the history says who did.
- The Rovo agent, the ten actions and the MCP server are declared and share the code paths
  the screens use. They have not been exercised on a site with Rovo enabled.
- The Teamwork Graph chain was read with real data: with Bitbucket connected to Jira, the
  review of a real incident showed its follow-up's merged pull request and production
  deployment, read as the person looking, and recorded that reading as evidence (E2).
- E4 was seen with the test pipeline switched off: a done follow-up offered "Confirm it is
  live", and after a named person confirmed it, the panel said "confirmed live by", not
  "deployed".
- The Automation action has run from a real rule on the development site: a production
  deployment fired it and the step succeeded.
- The bridge's Jira side was tested with signed requests: wrong secrets and stale requests
  are refused, a held change passes once answered.
- The pull request check ran on real Bitbucket pull requests: before pairing it passed and said
  nothing was checked; after pairing a FERN4-22 change "did not pass" (waits for FERN4-12), a
  FERN4-27 change passed with a note, and an answer recorded on the card reached Jira.
- On Bitbucket's Free plan a custom merge check can be added per repository only, and cannot
  be required, so it shows its result but does not block the merge. Both need Premium.
- Jira Service Management's "Major incident" field can be set only on its Premium plan, so
  a major incident has not been seen on the development site.
- A Rovo agent needs Rovo credits; the development site (Jira Free) has none.
- Installing an app that reads the Teamwork Graph needs an organisation admin.

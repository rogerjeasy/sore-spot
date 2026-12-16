# Sore Spot

**An incident is not over when service is restored. It is over when the follow-up ships.**

After an incident, the team promises the real fix as follow-up work, and the code keeps
changing while it waits. Sore Spot is a Forge app for Jira and Jira Service Management that
keeps each incident's code _sore_ until its follow-up is **deployed to production**, not
just closed.

It is for people like Dana, a reliability lead (a composite persona, not a real user) who
has to decide every Monday which "Low" follow-up is really urgent.

- **Warn.** Anyone about to change sore code, a person on the work item or a coding agent
  through MCP, gets one short card: what happened, the stopgap that must keep working, and
  the unfinished follow-up that would end the warning.
- **Weigh.** Every time work hits sore code, it is counted against the follow-up. The board ranks follow-ups by a
  published rule, and two Jira fields carry the counts, so Jira's own search sorts by them.
- **Heal.** When the follow-up's production deployment reaches Jira, the warning stops by
  itself, the work that was waiting is told to go ahead, and the stopgap is flagged safe to
  remove.

**[Sore Spot for GitHub](github/README.md)** brings the same loop to a repository: a GitHub
Action checks each pull request (one comment, and a failed check while an answer is
needed), sends a merged fix's files to the incident's owner, and reports production
deployments from a real pipeline, written into Jira's own deployment records under the
pipeline's name.

**Try it on a real record.** Start here loads "Wikimedia public record, replayed as of 12
February 2020": five real incidents, their real Phabricator follow-ups, and 86 real later
changes by 17 people to the fixed files, each linked to its public source. T216140, labelled
Low and still open today, ranks first. Fernhill Tickets, an invented company, is the second
world, with coding agents and answers.

**[Install Sore Spot for Jira][install-jira]**, then open **Apps → Sore Spot → Start here**.
App ID `21bfc380-4a78-40a3-92ab-d1de3e5bd714`.

## Who it is for

- **The engineer, or the coding agent, about to change old code** they were not there for.
  They get the story at the moment they can act on it, and one clear rule for when to ask.
  Agents change more code, faster, and were never in the incident channel. DORA's 2025
  report: AI adoption improves throughput and "still increases delivery instability".
- **The reliability or platform lead who owns the incident process.** Atlassian's own
  handbook gives priority actions four or eight weeks; Sore Spot shows which ones blew
  through it, and how often work keeps running into them.
- **The engineering manager deciding what ships next.** The counts sit on the follow-up, in
  Jira's own fields, so the backlog sorts by what hurts.

## What is different

Showing a past incident to the next person who changes the code is not new. Google tried a
version in 2011: its code review flagged files with a history of bug fixes, and a study of
that deployment found "no identifiable change in developer behavior". Developers ignored
the flag because nothing they did could make it go away
([Lewis et al., ICSE 2013](https://research.google/pubs/does-bug-prediction-support-human-developers-findings-from-a-google-case-study/)).
Sore Spot is built on the lesson: **a warning must name the one thing that ends it, and
then end.**

| | Sore Spot | A warning from incident history |
| --- | --- | --- |
| What the warning is | The **unfinished follow-up**: what it is, who owns it, how late it is | "Something went wrong here before" |
| When it ends | When the follow-up's **production deployment** is recorded in Jira. Done in Jira is not healed | Never, or when someone removes it by hand |
| What it sends back to the plan | **Counts**: times work hit it, plans that changed, work left waiting. They rank the follow-ups and are written into two Jira fields, so any backlog, filter or JQL sorts by them | Nothing |
| What happens when the fix ships | Cards stop everywhere, agents no longer need to ask a person, waiting work is told to go ahead in Jira, the stopgap is flagged safe to remove | Nothing |
| Who decides | Jira's records decide where a sore spot is and when it heals. People decide what it says. A model only drafts words | Often a model's score |

**Warnings go down to the code. Pressure goes up to the plan. Healing comes back from the
deployment.**

## The evidence, including what went wrong

- **The problem, on real history.** Wikimedia publishes its incidents, their follow-up tasks
  and the code changes that fixed them. Across 61 incidents (2019–2025) and 133 follow-ups,
  the files the fix changed were changed again while the follow-up was still open in
  **86.5%** of cases: a median of 4 changes by 3 different people. For follow-ups open more
  than 60 days, **98.8%**: a median of 13 changes by 5 people. One command reproduces it:
  [evidence/replay](evidence/replay/RESULTS.md).
- **The same on a second organisation.** GitLab.com runs its production incidents in
  public. Across 166 severity 1–2 incidents (2021–2026) and 321 corrective actions, the
  fix's files were changed again while the action was open in **81.6%** of cases, a median
  of 10 changes by 7 people; **95.2%** for those open more than 60 days. GitLab closes its
  actions far sooner (median 34 days against 197), and the share barely moves:
  [evidence/replay-gitlab](evidence/replay-gitlab/RESULTS.md).
- **The ending, on coding agents.** Two pre-registered trials, 198 headless Claude Code runs,
  with Sore Spot's own matching and agent text served by a local harness. After a fix had
  shipped, agents with Sore Spot completed **13 of 14** cleanups across both trials, by the
  pre-registered measure (one run left a failing test of its own). A leftover "do not
  remove" comment let **6 of 14** through, and a leftover instruction file **8 of 14**: a
  warning that never ends becomes the obstacle. No arm without any warning was run on
  cleanups, so this beats a stale warning, not no warning.
  [evidence/trial-v2](evidence/trial-v2/RESULTS.md).
- **The primary measure was not beaten.** Before the fix ships, agents with Sore Spot did
  stopgap and look-alike tasks safely in 13 of 16 runs, against 14 of 16 with nothing.
- **Before the fix ships.** In the second trial, with hazards that cannot be read from the
  code, agents with Sore Spot brought no incident back in 16 runs; the agent with no warning
  brought one back twice, in a file where no incident had happened but the same cause lives.
- **What went wrong.** In the first trial Sore Spot over-blocked: agents with it stopped
  safe work (0 of 8 done). We published it, changed the card's words and the agent skill,
  and ran the second trial. It still costs something on the incident's own files, where
  today's agent was already careful: 5 of 8 done there, against 8 of 8 with no warning. Both
  trials are small, our own world, one model; every limit is in each RESULTS.md.

## Try it in five minutes

Install, then open **Apps → Sore Spot → Start here**. No setup.

1. **Your own site.** Sore Spot reads the site's resolved incidents and the work linked to
   them, and lists the unfinished follow-ups and the incidents that keep coming back. Nothing
   there is sample data, and each viewer sees only what Jira lets them open.
2. **The whole loop in three steps.** One button creates a sample world as a real Jira
   project, every screen labelled "Sample data". Choose **Wikimedia's public record,
   replayed**: five real incidents, their real follow-ups and the 86 real changes that ran
   into their code, as of 12 February 2020, each work item linked to its public source. Or
   choose _Fernhill Tickets_, an invented company: seven incidents and five weeks of work
   that ran into them. The steps below are Fernhill's; Start here gives each world's own.
   - Open the board. The first row is labelled Low, five months past its four-week target,
     with work waiting for it. **Open the same ranking in Jira's own search**: the two Sore
     Spot fields sort it.
   - Check a change to a file where no incident ever happened, but the same cause lives.
     Answer "Waiting".
   - Record a production deployment of the follow-up. Two sore spots heal, and the waiting
     work is told to go ahead, in a Jira comment.
3. **Your own incident.** Two lines of text become a real incident, fix and follow-up on
   your site, with a file path of your choosing. Then check, answer and heal it yourself: the
   same rules, on records you made.
4. **Ask Rovo**, where the site has it. Ask Rovo → Agents → Sore Spot: "Which follow-ups
   are under the most pressure?" or "I'm about to change jobs/venue_payouts.py for
   FERN-29. What should I know?" Start here gives the prompts with your site's keys.
5. **A coding agent**, with or without Rovo. The same seven tools are an MCP server. [demo/](demo/README.md) holds
   the sample company's code and the agent skill, and the three commands that connect
   Claude Code to it.

One button removes the sample world. It goes to Jira's trash.

## Install

- **[Install Sore Spot for Jira][install-jira]** on a Jira site, with Jira Service Management if
  it has it. Then open **Apps → Sore Spot → Start here**.
- **[Install Sore Spot for Bitbucket](https://developer.atlassian.com/console/install/4c04f0eb-969b-41b8-a488-35d67202bde5?signature=AYABeH3HVE2YdxpaugC4ban6GjYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAANJov%2F3SQSd7duwpcG0n%2BxP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI0MuIFJj82dl6a9nyKxyJZJxJEKdxUfrN52DhikJrM8Bxw7tYyUf78ttdPbs8gUbj9hZUnsKaEigSwQC5zQiX%2FWtg%3D&product=bitbucket)**, optional: a pull request check that asks the
  same question, and the fix's files from merged pull requests. Pairing is under Sore Spot →
  Rules → Pair a code host.
- **[Sore Spot for GitHub](github/README.md)**, optional: a GitHub Action with the same pull
  request check, the fix's files from merged pull requests, past incidents' files from the
  commit history on day one (backfill mode), and production deployments reported by the deploy
  workflow, so a sore spot can heal from a real pipeline. Each repository is paired with a
  secret of its own: two repository secrets.

## Where it lives

| Place | Forge module | What it does |
| --- | --- | --- |
| Apps → Sore Spot | `jira:globalPage` | Start here, the board, Check a change, the review of a sore spot, a follow-up's pressure |
| A work item | `jira:issueContext` | The card, the answer, what the work waits for. Only on marked work items |
| Jira's backlog and JQL | `jira:customField` × 2 | "Times hit (30 days)" and "Work waiting", to sort any list by pressure |
| A dashboard | `jira:dashboardGadget` | What hurts most, beside the team's other numbers |
| Jira's deployment records | `devops:deploymentInfoProvider` | Deployments recorded by hand on sample data, and those a paired GitHub pipeline reports |
| Rovo, and outside coding agents | `rovo:agent`, `action` × 7, `rovo:mcp`, `rovo:skill` | Check before editing, answer a card, list pressure, report a fix's files |
| The Teamwork Graph | `requestTeamworkGraph`, as the viewer | The chain at review: the fix's pull requests and deployments |
| Background | `trigger`, `scheduledTrigger`, `consumer`, `sql` | Events, a five-minute pulse, a daily sweep, a job queue, Forge SQL |
| Settings → Apps | `jira:adminPage` | How this site marks incidents and follow-ups, when an answer is asked |

Every feature, the pull request check, the extras and how it is built:
[docs/features.md](docs/features.md). The rules every screen keeps: [the "never" list](#things-it-never-does).

## Things it never does

- It never says code is safe. No card means only that no recorded incident left a sore spot.
- It never heals a sore spot on its own judgement, and never lets a model decide whether a
  change is held. Records decide; people approve.
- It never ranks people or teams. A hit stores a salted one-way hash: enough to count
  distinct people, never to list them.
- It never shows words the incident's owner did not approve.
- It never shows anyone an incident, follow-up or waiting work item Jira would not show them.
- It never lets a failure look like a clear result.

## How it is built

- **One rule engine.** Matching, the lifecycle, pressure and ranking are plain code in
  `src/core` with no platform imports, enforced by lint. 808 tests (`npm test`).
- **Two ways of reading.** For a person on a screen or an agent working for them, Sore Spot
  reads Jira as that person, so Jira's permissions apply. In the background it reads as the
  app and shows nobody anything.
- **Writes that can be repeated.** Comments, links and field values go through a queue of
  effects, each with a unique key, so a retried job never writes twice.
- **A missed event is caught the next day.** The daily sweep evaluates every living sore
  spot again; a long read of a large site continues in a new job instead of timing out.

```bash
npm install
npm run check            # typecheck, lint, formatting, tests
forge deploy -e development
forge install -e development --product jira --site <your-site>.atlassian.net
```

Features that need a paid plan, and what Sore Spot does without them:
[friction.md](friction.md). A run on a freshly provisioned demo site, like a judge's:
[docs/verification.md](docs/verification.md).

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
- The deployment evidence comes from Jira's deployment records. Recording a deployment by
  hand is offered on sample data and on incidents made on Start here; on a site's own
  follow-ups only if a Jira admin turns it on under Rules, so a customer's real deployment
  records stay their pipeline's. Without a pipeline, the incident's owner confirms by hand
  that a follow-up is live. A GitHub deploy workflow can report through the bridge; the
  history names its run.
- The GitHub Action is tested against the bridge's own parser and signature rule, not yet
  on a real GitHub repository paired with a deployed site.
- The Rovo agent and its actions ran on a freshly provisioned demo site with Rovo
  ([docs/verification.md](docs/verification.md)). The MCP server needs a site admin to turn
  on the app's tools for outside clients; [demo/](demo/README.md) has the steps.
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

[install-jira]: https://developer.atlassian.com/console/install/21bfc380-4a78-40a3-92ab-d1de3e5bd714?signature=AYABeDoydY72MCJmWOEjcGrriUoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAALRaM2N0OVQk%2BvmdFjSu7D%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIjyVFOYVcSRlXnYohjAZHYzeA%2FWg1Oe4A2OxX7BLfeaII5nGywOlkifGBodehbMvJIt1%2BJfqhjH%2FS3I2WjSVS7Zbw%3D&product=jira

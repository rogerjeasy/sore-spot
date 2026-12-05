# Sore Spot

**An incident is not over when service is restored. It is over when the follow-up ships.**

Sore Spot is a Forge app for Jira. After an incident is resolved, the code it touched stays
_sore_ until the promised follow-up is done and deployed. While it is sore, anyone about to
change that code, a person or a coding agent, is told what happened there, what to watch
for, and what is still unfinished. Every time that happens it is counted, so the follow-up
that hurts most rises to the top of the backlog by itself. When the follow-up ships, the
sore spot heals and everything that was waiting is told to go ahead.

It runs entirely on Forge. Nothing leaves Atlassian.

## The loop

| Step      | What happens                                                                                                                                                                                                          |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Warn**  | A change that touches a sore file gets a card: the incident, what to watch for, the stopgap, what is still open. After a severe incident the card asks for one of three answers: not affected, plan changed, waiting. |
| **Weigh** | Each run-in, each changed plan and each piece of waiting work is counted against the follow-up. The board ranks follow-ups by a published rule. No score, and no model.                                               |
| **Heal**  | When every follow-up is done, and deployed if it has code, the sore spot heals. Cards stop. Work that was waiting gets a comment in Jira and its blocking link is removed. The stopgap is flagged as safe to remove.  |

A sore spot has three states: **○ proposed** (read from the records, shown to nobody as a
warning until the incident's owner approves the words), **● open**, **✓ healed**.

## Try it in three minutes

Open **Apps → Sore Spot → Start here**.

1. **What we found on your site.** Sore Spot reads the site's resolved incidents and the
   work linked to them. Nothing here is sample data.
2. **See it work in three minutes.** One button creates _Fernhill Tickets_, an invented
   company, as a real Jira project: six incidents, their follow-ups, and five weeks of
   work that ran into them. Then:
   - open the board: the first row has been open for months, is labelled Low, and has
     work waiting for it;
   - check a change against a file where no incident ever happened, and answer "Waiting";
   - record a production deployment on the first follow-up: two sore spots heal, and the
     waiting work is told to go ahead.

   Each step is marked done when the records say it happened, and the page says when the
   whole loop is walked. One button removes it all. The sample project goes to Jira's trash.

3. **Make your own incident.** Two lines of text become three real work items. From there
   everything is the ordinary path: review, check, heal, with the next step always the one
   primary button.

Sample and real records never mix in a count, and every sample screen says "Sample data".

## Where it shows up in Jira

| Place                         | Forge module                                     | What it is for                                                                                         |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Apps → Sore Spot              | `jira:globalPage`                                | Start here, the board, Check a change, the review of a sore spot, a follow-up's pressure, Rules        |
| A work item's side panel      | `jira:issueContext`                              | The cards for this work, its answer, what it waits for. Shown only on work items Sore Spot has marked. |
| Two number fields             | `jira:customField`                               | "Run into (30 days)" and "Work waiting", so any board, filter or JQL can sort by pressure              |
| A Jira dashboard              | `jira:dashboardGadget`                           | "What hurts most": the board's first rows and the published rule, beside the team's other numbers      |
| Jira's own deployment records | `devops:deploymentInfoProvider`                  | The test pipeline, for sites where no pipeline reports to Jira yet                                     |
| Rovo                          | `rovo:agent`, `action` × 6                       | "Which follow-ups are under the most pressure?", "I am about to change a file. What should I know?"    |
| Outside coding agents         | `rovo:mcp`, `rovo:skill`                         | The same six tools, and a skill that tells an agent to check before it edits                           |
| Settings → Apps               | `jira:adminPage`                                 | How this site marks incidents and follow-ups, when an answer is asked, how far an agent may go alone   |
| Background                    | `trigger`, `scheduledTrigger`, `consumer`, `sql` | Events, a five-minute pulse for deployments, a daily sweep, a job queue, Forge SQL                     |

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

## Which files did the fix change?

Jira cannot see it. The incident's owner names the files at review, or a coding agent that
has the repository reports them with `report-fix-files`. Reported files arrive as proposed
places: they warn nobody until the owner approves them. The owner is told on the incident in
one comment, the board flags the sore spot, and the review lists who reported each file.
Reporting needs the right to comment on the incident, and only plain paths are accepted.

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
- **The layers are enforced.** ESLint forbids `core` from importing the platform, `shared`
  from importing `@forge/*`, and the frontend from importing the backend. It also caps file
  length (220 lines), function length (60), parameters (4) and complexity (12).

## Running it

```bash
npm install
npm run check            # typecheck, lint, formatting
forge lint               # the manifest
forge deploy -e development
forge install -e development --product jira --site <your-site>.atlassian.net
```

The app asks for these scopes: `read:jira-work`, `write:jira-work`, `read:jira-user`,
`manage:jira-configuration`, `manage:jira-project`, `storage:app`,
`read:deployment-info:jira`, `write:deployment-info:jira`. `manage:jira-project` exists only
so that the sample world and "Make your own incident" can create a project and a component.

## Known limits

- Jira cannot see which files a fix changed, so the incident's owner names them at review.
- A service on a card is a Jira component. A match on a service alone is a planning note:
  it is shown, and it is not counted.
- The deployment evidence comes from Jira's deployment records. Where no pipeline reports
  to Jira, the test pipeline records a deployment by hand, and the history says who did.
- The Rovo agent, the six actions and the MCP server are declared and share the code paths
  the screens use. They have not been exercised on a site with Rovo enabled.

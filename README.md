<div align="center">

# Sore Spot

### An incident is not over when service is restored. It is over when the follow-up ships.

**A Forge app for Jira and Jira Service Management. It keeps the code an incident's fix touched
_sore_ until the follow-up is deployed to production: it warns every person and coding agent
who touches that code, ranks follow-ups by what they actually cost, and heals itself the moment
the fix reaches production.**

[![Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC?logo=atlassian&logoColor=white)](https://developer.atlassian.com/platform/forge/)
[![Jira and JSM](https://img.shields.io/badge/Jira%20%2B%20JSM-incidents%20to%20deployments-2684FF?logo=jira&logoColor=white)](#how-it-works)
[![Rovo and MCP](https://img.shields.io/badge/Rovo%20%2B%20Atlassian%20MCP-7%20agent%20tools-6554C0)](#for-coding-agents-rovo-and-mcp)
[![Teamwork Graph](https://img.shields.io/badge/Teamwork%20Graph-healing%20evidence-36B37E)](#how-it-works)
[![Tests](https://img.shields.io/badge/tests-2%2C006%20passing-success)](#run-it-yourself)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

**[Install for Jira][install-jira]** · **[Try it in three minutes](#try-it-in-three-minutes)** ·
**[For judges](#for-judges)** · **[The evidence](#the-evidence-including-the-misses)** ·
**[Watch it heal](#one-loop-run-live-on-17-december-2026)**

<a href="https://youtu.be/F1YT33jlR7c"><img src="docs/images/video.png" width="720" alt="Watch the 3-minute demo of Sore Spot on YouTube"></a>

**[▶ Watch the 3-minute demo](https://youtu.be/F1YT33jlR7c)**: the whole loop, run live on the production app.

</div>

| ![The Follow-ups board in Jira, with WMR-6 under "Ship this next"](docs/images/01-board.png) | ![A pull request comment from the GitHub Action: Sore Spot passes, with the answer a person confirmed in Jira](docs/images/05-pr-check.png) | ![The work item panel of WMR-6 after its deployment: Shipped, one sore spot healed, one waiting work item told to go ahead](docs/images/09-healed.png) |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Weigh.** "Ship this next": WMR-6, labelled Low, ranks first, and the board says why.       | **Warn.** A pull request passes once a person in Jira has confirmed the agent's answer.                                                     | **Heal.** Its production deployment heals the sore spot and tells waiting work to go ahead.                                                            |

> Labels are a guess made once, in a meeting. The code keeps count every day.

## For judges

| Criterion                    | What to look at                                                                                                                                                                                                                                                | Where                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Technological implementation | One rule engine with no platform imports; 17 kinds of Forge module in one manifest; a signed bridge for GitHub and Bitbucket; a pipeline's real deployment healing a sore spot; 2,006 tests, one of which checks every number in these docs                    | [How it works](#how-it-works), [`src/core`](src/core), [verification](docs/verification.md), [FACTS.md](FACTS.md)         |
| Design                       | Three verbs, three states, one short card. "Start here" walks a judge through the whole loop in three steps, on real public data. "Done, not deployed" is its own state, and every ranking says why                                                            | [Try it](#try-it-in-three-minutes), [What it does](#what-it-does-warn-weigh-heal)                                         |
| Potential impact             | Atlassian's own handbook describes this exact gap. Fix files were **2.4×** as likely as matched files to draw the next incident while the follow-up was open. On a real site's own records, day one, it found a follow-up whose incident came back on 101 days | [Why it exists](#why-it-exists), [The evidence](#the-evidence-including-the-misses), [Day one](#day-one-on-your-own-site) |
| Innovation                   | A warning that **ends when the fix ships**, counts that flow **back into Jira's own fields**, and an agent's answers that count only once a **person confirms them in Jira**                                                                                   | [How it differs](#how-it-differs)                                                                                         |
| Presentation                 | [A three-minute film](https://youtu.be/F1YT33jlR7c) of the whole loop, run live on the production app; the seven steps are written out below                                                                                                                   | [One loop, run live](#one-loop-run-live-on-17-december-2026)                                                              |
| Trust and permissions        | Reads as the person; a person stands behind every word and agent answer; no outbound calls; every scope explained                                                                                                                                              | [Trust model](#trust-model-what-it-reads-as-whom-and-why)                                                                 |
| Bonus: Atlassian MCP         | Seven tools on the Atlassian MCP server and a skill; Claude Code checked over OAuth before editing, and its pull request waited for a person                                                                                                                   | [For coding agents](#for-coding-agents-rovo-and-mcp), [demo/](demo/README.md)                                             |

### Everything live, one click each

| What                                       | Link                                                                                                                                                                   | Needs                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| The app, on your own Jira site             | [Install for Jira][install-jira], then Apps → Sore Spot → Start here                                                                                                   | A Jira admin, about three minutes |
| A pull request a coding agent opened       | [PR #7](https://github.com/rogerjeasy/operations-puppet/pull/7), its check [run 49984287428](https://github.com/rogerjeasy/operations-puppet/actions/runs/49984287428) | Nothing                           |
| The deploy that healed a sore spot         | [PR #8](https://github.com/rogerjeasy/operations-puppet/pull/8) and [deploy run 49988534102](https://github.com/rogerjeasy/operations-puppet/actions/runs/49988534102) | Nothing                           |
| The first real `backfill`                  | [run 49944779281](https://github.com/rogerjeasy/operations-puppet/actions/runs/49944779281): 60,000 commits read, 19 files proposed                                    | Nothing                           |
| Every study and trial                      | [evidence/](evidence)                                                                                                                                                  | Python, to re-run                 |
| What was seen live and what is only tested | [docs/verification.md](docs/verification.md)                                                                                                                           | Nothing                           |

<details>
<summary><b>Codegeist 2026 requirements, met</b></summary>

| Requirement                               | How Sore Spot meets it                                                                       | Evidence                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Built on Atlassian Forge                  | One Forge app, plus a Bitbucket Forge companion                                              | [manifest.yml](manifest.yml), [bitbucket/manifest.yml](bitbucket/manifest.yml) |
| Integrates at least one Atlassian product | Jira, Jira Service Management, Rovo, the Atlassian MCP server, the Teamwork Graph, Bitbucket | [How it works](#how-it-works)                                                  |
| Category                                  | Apps for Software Teams                                                                      |                                                                                |
| Bonus: Best app with Atlassian MCP        | Seven tools on `rovo:mcp` and a `rovo:skill`, used live by Claude Code over OAuth            | [For coding agents](#for-coding-agents-rovo-and-mcp)                           |
| New during the submission period          | First commit on 4 December 2026, "Set up the Forge project"                                  | This repository's history                                                      |
| Judges can install and test it            | An installation link and a three-step walk on real public data, with no setup                | [Try it](#try-it-in-three-minutes)                                             |

</details>

## Why it exists

On 11 February 2019 Wikimedia had a
[Varnish incident](https://wikitech.wikimedia.org/wiki/Incidents/2019-02-11_varnish). The
[fix](https://gerrit.wikimedia.org/r/c/operations/puppet/+/488445) changed
`modules/varnish/manifests/instance.pp`, and the follow-up,
[T216140](https://phabricator.wikimedia.org/T216140), was filed as **Low**. 331 days later the
fix for [another incident](https://wikitech.wikimedia.org/wiki/Incidents/2020-01-08_mw-api)
changed `instance.pp` again. On 16 December 2026, T216140 still read "Open, Low". The causes
were different; the code was the same.

It is not a Wikimedia problem. Atlassian's
[Incident Management Handbook](https://www.atlassian.com/incident-management/handbook/postmortems)
gives priority actions a 4- or 8-week target, and says: _"We built some custom reporting using
the Jira REST APIs to track how many incidents of each severity have not had their root causes
fixed."_ Google's [SRE Workbook](https://sre.google/workbook/postmortem-culture/): _"a postmortem
without subsequent action is indistinguishable from no postmortem."_

**Dana**, a reliability lead (a persona drawn from these sources, not a real person), faces
twenty-odd late follow-ups every Monday, all labelled Low or Medium, and nothing says which one
is really urgent. Her teammates, and now their coding agents, keep editing the code those
follow-ups would fix, unaware that a stopgap is holding it together.

Sore Spot is the report Atlassian built for itself, turned into a product that also warns the
next person at the moment of change, and switches itself off when the fix actually ships.

## What it does: warn, weigh, heal

A resolved incident with unfinished follow-up work leaves a **sore spot** on the code its fix
touched, until the follow-up reaches production.

- **Warn.** Anyone about to change sore code, in a Jira work item, in Rovo, in a coding agent
  over MCP or in a pull request check, gets one short card in words the incident's owner
  approved: what happened, the stopgap that must keep working, and the follow-up that would end
  the warning. By default an agent's answer counts only once a person confirms it in Jira.
- **Weigh.** Every change that touches sore code is a **hit**, counted against the follow-up.
  Follow-ups are ranked by a published rule, never by their label: the incidents each would
  heal, then on how many separate days its incident came back (a title match within 24 hours
  counts once, with the alert count beside it), then work waiting on it, then times hit in 30
  days, then age. Two Jira fields, "Sore Spot: times hit (30 days)" and "Sore Spot: work
  waiting", carry the counts, so Jira's own search, backlog and dashboards sort by them.
- **Heal.** When the follow-up's **production deployment** reaches Jira (from a pipeline, a
  change record or the Teamwork Graph), the warnings stop, waiting work is told in Jira that it
  can go ahead, and the stopgap is flagged safe to remove. **Done is not healed:** a follow-up
  marked Done but not deployed keeps warning, and its panel says so. The exceptions are listed
  in [docs/verification.md](docs/verification.md#when-a-sore-spot-heals).

| ![Jira's own search sorted by Sore Spot's "times hit" field: the Low follow-up above four Highs](docs/images/02-search.png) | ![WMR-6 marked Done: its panel reads "Done, not deployed" and the warnings stay](docs/images/08-done-not-deployed.png) |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Jira's own search, sorted by Sore Spot's field, puts the Low follow-up above four Highs.                                    | Marked Done but not deployed: the panel says so, and the warnings stay.                                                |

## One loop, run live on 17 December 2026

[Watch it in the film](https://youtu.be/F1YT33jlR7c). On the production app, with Wikimedia's public record loaded, and a real GitHub fork,
[rogerjeasy/operations-puppet](https://github.com/rogerjeasy/operations-puppet):

1. **Dana's Monday.** The Follow-ups board ranks WMR-6 (T216140), labelled Low, first. It ties
   with the next follow-up on incidents, repeats and waiting work, so hits decide: 9 in 30
   days against 8.
2. **A coding agent checks first.** Claude Code, connected to Sore Spot over the Atlassian MCP
   server, calls `check-change` before editing `instance.pp` and answers the 2 sore spots its
   change touches.
3. **The pull request waits for a person.** The required check on
   [PR #7](https://github.com/rogerjeasy/operations-puppet/pull/7) holds the change: the
   agent's answer is not confirmed yet.
4. **A person confirms in Jira.** One click on the work item confirms the agent's answers, with
   a name and a date, and the waiting check passes by itself
   ([run 49984287428](https://github.com/rogerjeasy/operations-puppet/actions/runs/49984287428)).
5. **Done is not deployed.** WMR-6 is marked Done. Its panel reads "Done, not deployed", and
   the warnings stay.
6. **The fix ships.** [PR #8](https://github.com/rogerjeasy/operations-puppet/pull/8) merges.
   [Deploy run 49988534102](https://github.com/rogerjeasy/operations-puppet/actions/runs/49988534102)
   reports the production deployment in a signed request, the sore spot heals, and WMR-27, the
   change that was waiting, is told to go ahead.
7. **The chain is on record.** The review reads it back from the Teamwork Graph: "Deployment of
   WMR-6, reported by GitHub Actions · production · successful".

| ![Claude Code checks its change over MCP and says the pull request waits for a person](docs/images/04-agent.png) | ![The chain from the Teamwork Graph: the deployment of WMR-6 reported by GitHub Actions](docs/images/10-teamwork-graph.png) |
| ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Step 2: the agent checks over MCP and answers the 2 sore spots it touches.                                       | Step 7: the incident-to-deployment chain, read from the Teamwork Graph.                                                     |

## How it differs

A warning about a past incident is not new. **A warning that ends when the fix ships, and that
sends its counts back into the backlog, is.** Google learned why the ending matters in 2011:
developers ignored a code-review flag on files with a history of bug fixes, because nothing they
did made it go away
([Lewis et al., ICSE 2013](https://research.google/pubs/does-bug-prediction-support-human-developers-findings-from-a-google-case-study/)).

|                                                                             | Ends when                                 | Ranks follow-ups by                                      | Knows the code                             |
| --------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------- | ------------------------------------------ |
| Incident tools' action items (Jira Service Management, incident.io, Rootly) | the ticket is Done                        | due date, label                                          | changes around the incident                |
| Jira's Development panel                                                    | warns no one                              | nothing                                                  | its own commits and deployments            |
| Code hotspot tools                                                          | never                                     | file activity                                            | yes, but no incident                       |
| Agent rule files, "do not remove" comments                                  | someone deletes them                      | nothing                                                  | a line in a file                           |
| **Sore Spot**                                                               | **the follow-up's production deployment** | **incidents it heals, repeats, waiting work, then hits** | **the fix's files, approved by its owner** |

## Who decides what

**Code matches, ranks and heals. The model only drafts words, and the incident's owner approves
them. A person stands behind every answer an agent gives.**

Matching, the lifecycle, pressure and ranking are plain TypeScript in [`src/core`](src/core),
with no platform imports, enforced by lint. Forge LLM drafts a card's first "What happened" and
"Watch for"; nothing it writes reaches anyone until the owner approves it.

**Things it never does**

- **It never ends a warning because a ticket says Done.** It waits for the production
  deployment.
- **It never lets a model decide** whether a change is held or a sore spot has healed, and never
  shows words the incident's owner did not approve.
- **It never warns from unapproved files.** Files proposed by pull requests, agents or
  `backfill` wait for the incident's owner.
- **It never shows anyone a work item Jira would not show them**, and never lets a failure look
  like a clear result.
- **It never says code is safe.** No card means only that no recorded incident left a sore spot.
- **It never ranks people.** A hit stores a salted one-way hash, enough to count people, not to
  name them.

## Trust model: what it reads, as whom, and why

Three rules hold everywhere:

1. **Read as the person.** For a person, or an agent working for them, Sore Spot reads Jira and
   the Teamwork Graph as that person, so nobody sees a work item Jira would not show them. In
   the background it reads as the app, and then it counts but names nothing; a follow-up with a
   Jira security level is never named to anyone outside it.
2. **A person stands behind every word and every answer.** The incident's owner approves a
   card's words and its files. An agent's answer counts once a person confirms it in Jira, and
   on a pull request that confirmation is bound to the commit it was given for.
3. **Nothing leaves Atlassian; everything that comes in is signed.** The app makes no outbound
   calls. The GitHub Action and the Bitbucket app reach it only through one web trigger, with
   HMAC-SHA256 signatures, a five-minute limit and replay refusal. Commit authors arrive as a
   one-way hash; file contents never arrive at all.

Every permission the app asks for, and why:

| Scope                                                                                         | Why Sore Spot needs it                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read:jira-work`                                                                              | Read incidents, their follow-ups and links, and the work item being checked                                                                                                              |
| `write:jira-work`                                                                             | Tell waiting work it can go ahead (a comment), link records, write the two pressure fields                                                                                               |
| `read:jira-user`                                                                              | Name who owns, approved or confirmed something, and check who may see a work item                                                                                                        |
| `read:deployment-info:jira`                                                                   | Read the production deployments that heal a sore spot                                                                                                                                    |
| `write:deployment-info:jira`                                                                  | Record deployments a paired pipeline reports, or one recorded by hand on sample data                                                                                                     |
| `send:notification:jira`                                                                      | Tell an incident's owner that a new sore spot is waiting for review                                                                                                                      |
| `storage:app`                                                                                 | The app's own Forge SQL database and storage; nothing is kept anywhere else                                                                                                              |
| `read:graph:issue:jira`, `read:graph:deployment:external`, `read:graph:pull-request:external` | Read the incident-to-deployment chain from the Teamwork Graph, as the viewer                                                                                                             |
| `manage:jira-project`, `manage:jira-configuration`                                            | Only for the sample worlds and "Make your own incident": they create a Jira project and a component. No other feature uses them, and removing a sample moves its project to Jira's trash |

What it keeps, and where: [PRIVACY.md](PRIVACY.md).

## The evidence, including the misses

Every number is reproducible from its folder, and `test/docs/facts.test.ts` fails if any
document quotes a number that differs from [FACTS.md](FACTS.md).

| Question                                                                       | Result                                                                                                                                                                                                                    | Where                                                                                          |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Do an incident's fix files draw the next incident while the follow-up is open? | **Yes: 2.4×** as likely as matched files of similar activity in the same repository (95% CI 1.8–3.2; Wikimedia 4.1×, GitLab.com 2.3×), over 61 and 166 public incidents. Design committed before any outcome was computed | [evidence/replay-baseline](evidence/replay-baseline/RESULTS.md)                                |
| Is ordinary churn the signal?                                                  | **No.** Fix files changed again while the follow-up was open in 86.5% (Wikimedia) and 81.6% (GitLab.com) of cases, but that is only 1.3× matched files: busy code keeps changing. We no longer quote it as impact         | same                                                                                           |
| Does the risk end when the follow-up closes?                                   | **Not shown.** 3.2× while open, still 2.8× in the year after close (ratio 0.88, 95% CI 0.65–1.22). Close dates record Done, not deployment, so this neither tests nor supports Sore Spot's own rule                       | [evidence/replay-after-close](evidence/replay-after-close/RESULTS.md)                          |
| Once the fix ships, do agents clean up the stopgap?                            | **13 of 14** with Sore Spot, against 6 of 14 with a leftover "do not remove" comment and 8 of 14 with a leftover instruction file. No arm with nothing was run on cleanups                                                | [evidence/trial](evidence/trial/RESULTS.md), [evidence/trial-v2](evidence/trial-v2/RESULTS.md) |
| Before it ships, are agents safer with it? (the primary measure)               | **Not beaten.** Safe and done in 13 of 16 runs, against 14 of 16 with nothing; only agents with nothing brought an incident back (twice)                                                                                  | [evidence/trial-v2](evidence/trial-v2/RESULTS.md)                                              |
| What does it cost?                                                             | It over-blocked: 0 of 8 stopgap tasks done in trial 1; after we rewrote the card, 5 of 8 in trial 2, against 8 of 8 with nothing                                                                                          | same                                                                                           |

Two pre-registered trials, 198 headless Claude Code runs, one model, our own sample code and
Sore Spot's matching and agent text in a local harness. Association, not cause.

## What we'll tell you before you find it

- **The Wikimedia sample is replayed.** It is Wikimedia's public record (5 real incidents, their
  follow-ups and 86 real later changes by 17 people), with 12 February 2020 treated as today.
  Card words and priorities are ours. The real T216140 is still open. Not endorsed by
  Wikimedia.
- **PR #8 is only a first step toward T216140.** We marked WMR-6 Done to show the heal.
- **The fork's "production" is a GitHub Pages page** its deploy job builds; no Puppet code runs
  anywhere. What is real is the pipeline's signed report and Sore Spot's response.
- **The board in the film was shot on a second test site** with the same sample, because the
  demo site's follow-up had already shipped. The narration is the maker's own voice, cloned
  locally.
- **Fernhill Tickets**, the second sample world and the coding-agent demo repository, is
  invented.
- **On sample data you may confirm your own agent's answers** and record a deployment by hand.
  On a site's own records, Sore Spot asks for someone else, and hand-recorded deployments are off
  unless a Jira admin turns them on.
- **Seen live versus only tested** is itemised in [docs/verification.md](docs/verification.md).

## Try it in three minutes

**[Install Sore Spot for Jira][install-jira]**, then open **Apps → Sore Spot → Start here**.
App ID `21bfc380-4a78-40a3-92ab-d1de3e5bd714`. No setup, no accounts.

1. **Load "Wikimedia public record, replayed"** (needs a Jira admin, such as the installer). It
   creates a Jira project labelled as sample data, each record linked to its public source.
2. **Open Follow-ups.** T216140, labelled Low, ranks first, and the board says why. Open Jira's
   own search, sorted by Sore Spot's two fields.
3. **Check the change Start here names** (a real Gerrit change, in review that day) and answer
   "Waiting". Then **record T216140's production deployment**: its sore spot heals and the held
   change is told to go ahead.

Then ask Rovo (Agents → Sore Spot: "Which unfinished follow-ups cost the most?"), or connect a
coding agent ([demo/](demo/README.md)). One button removes a sample world.

## Day one on your own site

- **Start here reads your site:** resolved incidents, their unfinished follow-ups (a linked
  Problem counts by default) and the incidents that keep coming back. Nobody is warned until an
  incident's owner reviews its sore spot.
- **Files, with nothing to type, still approved by a person.** Jira cannot see which files a fix
  changed. The GitHub Action's `backfill` mode reads the repository's history once, groups each
  commit's files by the Jira keys its message names (or another tracker's ids, such as
  Wikimedia's `Bug: T216140`), and proposes them to each incident's owner. On the demo fork, one
  real run read 60,000 commits and proposed 19 files.
- **Times hit, from day one.** The same run counts past commits that changed those files (400
  days by default) as hits, so the ranking means something before the first pull request is
  checked.
- **Healing from your pipeline:** Jira's deployment records, the GitHub Action, change records
  or the Teamwork Graph. Without one, the owner confirms by hand, and it says so.

![The Follow-ups board on a real site's own records: MOBL-37 ranks first](docs/images/12-real-site.png)

_On a real site's own records, with no sample data, MOBL-37 ranks first: its incident came back
on 101 separate days (161 alerts with the same title, which the board says may be one alert
repeating)._

## For coding agents: Rovo and MCP

The same seven agent tools serve a Rovo agent and an MCP server on the Atlassian MCP server
(`rovo:mcp`): `check-change`, `answer-sore-spot`, `list-pressure`, `list-waiting`,
`unfinished-from-incident`, `report-fix-files` and `get-cure-brief`. A `rovo:skill`
([skills/sore-spot-check](skills/sore-spot-check)) tells any outside agent to check before it
edits, using four of them.

First, an org admin turns the tools on: admin.atlassian.com → Apps → Sites → your site →
Connected apps → Sore Spot. Then:

| Client                   | How to connect                                                                                                                                           | Status                       |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| **Claude Code**          | `claude mcp add --transport http sore-spot https://mcp.atlassian.com/forge/21bfc380-4a78-40a3-92ab-d1de3e5bd714`, then `/mcp` and approve in the browser | Seen live, 17 December 2026  |
| **Rovo**, inside Jira    | Agents → Sore Spot: "Which unfinished follow-ups cost the most?"                                                                                         | Seen live; uses Rovo credits |
| **Any other MCP client** | Streamable HTTP at the same address, with OAuth                                                                                                          | Not tested by us             |

Each reply opens with its result ("Result: go ahead.", "answer needed"), and each answer says
"Confirmed by <name>, <date>" or "Not confirmed yet". A sample repository and the exact prompts
to try: [demo/README.md](demo/README.md).

## How it works

```mermaid
flowchart LR
  subgraph ATL["Atlassian Cloud: one Forge app"]
    JSM["Jira Service Management<br/>incidents, follow-ups, change records"] --> CORE
    DEP["Jira deployments<br/>+ Teamwork Graph"] -->|"the off switch"| CORE
    CORE["src/core<br/>match · rank · heal<br/>(plain code, no model)"] --> UI["Jira: page, panel,<br/>2 fields, gadget"]
    CORE <--> TOOLS["7 agent tools<br/>rovo:agent · rovo:mcp · rovo:skill"]
    LLM["Forge LLM<br/>drafts words only"] -.->|"owner approves"| CORE
    CORE <--> SQL[("Forge SQL")]
  end
  AGENT["Coding agent<br/>(Claude Code)"] -->|"MCP, OAuth"| TOOLS
  CI["GitHub Action /<br/>Bitbucket app"] -->|"HMAC-signed web trigger"| CORE
```

**Jira's deployment record is the off switch.** The idea works only because Jira already knows
when code reaches production. Sore Spot reads that record, through
`devops:deploymentInfoProvider`, change records and the Teamwork Graph, as the one fact that
ends a warning.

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

- **Two ways of reading.** For a person, or an agent working for them, Sore Spot reads Jira as
  that person. In the background it reads as the app and shows nobody anything.
- **Writes that can be repeated.** Comments, links, deployment records and notifications go
  through a queue of effects, each with a unique key and run under one claim at a time. An
  effect that fails five times is given up and listed for a Jira admin, in plain words.
- **One secret per pairing.** A GitHub pairing covers one repository and a Bitbucket pairing one
  workspace. Bridge requests are signed (HMAC-SHA256) and refused after five minutes or if seen
  before. A GitHub pairing made now reports deployments only with its own deployment secret,
  kept in the protected production environment.
- **Nothing leaves Atlassian.** The app makes no outbound calls, and its data stays in its own
  Forge SQL and storage. Its only public address is the signed web trigger. That trigger is
  also why the Jira app does not carry the "Runs on Atlassian" badge, a trade we chose on
  purpose ([friction.md](friction.md)).

Optional companions, paired under Sore Spot → Settings → Pair a code host:
**[Sore Spot for GitHub](github/README.md)**, a GitHub Action (pull request check, a merged
fix's files, `backfill`, production deployments), and
**[Sore Spot for Bitbucket][install-bitbucket]** (merge check, a merged fix's files). Every
feature in detail: [docs/features.md](docs/features.md).

## Run it yourself

```bash
npm install
npm run check            # typecheck, lint, formatting, 2,006 tests
forge deploy -e development
forge install -e development --product jira --site <your-site>.atlassian.net
```

## Repository

```
src/core          the rules: matching, lifecycle, pressure, ranking, healing (no platform imports)
src/backend       Jira and JSM reads, Forge SQL store, effects queue, jobs, sample worlds, the bridge
src/frontend      UI Kit screens: Start here, Follow-ups, Check a change, Settings, panel, gadget
src/shared        words, settings and view contracts shared by both sides
github            Sore Spot for GitHub: a dependency-free GitHub Action
bitbucket         Sore Spot for Bitbucket: a companion Forge app with a merge check
skills            the rovo:skill that tells outside agents to check first
demo              a sample repository and steps for a real coding agent over MCP
evidence          the baseline study, the after-close study, the replays and both agent trials
test              2,006 tests, including the docs-against-FACTS.md check
docs              features, verification (live vs tested), the full known limits, install links
```

## Known limits

The full list, with every condition: [docs/verification.md](docs/verification.md#known-limits). Paid-plan features:
[friction.md](friction.md).

- **The evidence is association, not cause**, and the trials are small: one model, our own
  code.
- **Exceptions to "deployed":** Done alone heals only for a follow-up with no code (a runbook)
  or on a confirmation by someone who may edit every incident it covers. A sore spot spanning
  several repositories heals only on its owner's confirmation.
- **Jira's deployment search does not date a deployment**, so one already on record when Sore
  Spot first looks waits for its owner to confirm the fix is live.
- **Matching is by file, not line.** A service or a whole repository is only a planning note:
  shown, never counted.
- **A workflow runs from the pull request's branch.** Protect `.github/workflows/` with
  `CODEOWNERS`, require the check, and keep the deployment secret in the protected environment
  ([github/README.md](github/README.md#6-keep-the-workflow-itself-out-of-reach)).
- **Plans and credits:** a Rovo agent needs Rovo credits; on Bitbucket's Free plan the merge
  check is advisory; Jira Service Management's "Major incident" field needs Premium.

## What's next

- A pilot with a real team on its own code: `backfill`, a month of hits, and a before-and-after
  study of whether files stop drawing incidents once the follow-up ships.
- The Atlassian Marketplace listing, and more deployment sources.
- **Who pays:** the reliability lead who answers for repeat incidents. Free to start, then per
  user above a free tier.

## Privacy, terms and license

What Sore Spot keeps and where: [PRIVACY.md](PRIVACY.md). Using the app: [TERMS.md](TERMS.md).
The code is MIT-licensed ([LICENSE](LICENSE)). Every number in these docs, with its source:
[FACTS.md](FACTS.md).

[install-jira]: https://developer.atlassian.com/console/install/21bfc380-4a78-40a3-92ab-d1de3e5bd714?signature=AYABeDoydY72MCJmWOEjcGrriUoAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAALRaM2N0OVQk%2BvmdFjSu7D%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIjyVFOYVcSRlXnYohjAZHYzeA%2FWg1Oe4A2OxX7BLfeaII5nGywOlkifGBodehbMvJIt1%2BJfqhjH%2FS3I2WjSVS7Zbw%3D&product=jira
[install-bitbucket]: https://developer.atlassian.com/console/install/4c04f0eb-969b-41b8-a488-35d67202bde5?signature=AYABeH3HVE2YdxpaugC4ban6GjYAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB9qSMNLEMwl6otxjHeKUZZAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDA%2FBnR4RKsaaDO6UKwIBEIA7w8uibs2lyQQUb1REfULmYIoiA6pkJ3G%2BYC6Rk%2F5J1g9%2BXU2ES0%2Bv0zExYU9YWoB%2FODTglC34QNo7Gm8AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFx%2BHaI1dytw%2BkJ%2FomY0hWcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMsTb8LvKkzrTcm5DgAgEQgDv1%2BxObOfIkpMJ4MHcZzMlP26n4nwYbupRw6%2FPpVmwf3Vw6wxCCwQI5FzV1WB72KWhZotYAOs9fFyA8swAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXRFYPFaBScqIZ%2FegPprgs4AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzppsXntvg09m7KU0ACARCAO9MgUaSkWNQfZgWCG9UxYM2jQ58MaAGHxiE2z7xNy19hhD24EIg0rggTPbbpbb2mQ5TAhnkzbslYQ8fZAgAAAAAMAAAQAAAAAAAAAAAAAAAAANJov%2F3SQSd7duwpcG0n%2BxP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI0MuIFJj82dl6a9nyKxyJZJxJEKdxUfrN52DhikJrM8Bxw7tYyUf78ttdPbs8gUbj9hZUnsKaEigSwQC5zQiX%2FWtg%3D&product=bitbucket

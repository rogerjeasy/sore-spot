# Sore Spot for GitHub

A GitHub Action that connects a GitHub repository to Sore Spot in Jira. It does four jobs:

1. **Checks each pull request.** It reads which files the pull request changes, asks Sore Spot
   whether they touch a sore spot, and writes one comment with what it found. While an answer
   is needed, the step fails, so a required status check holds the merge.
2. **Proposes a merged fix's files.** When a pull request that names an incident, or the work
   item that fixed it, is merged, its files go to the incident's owner as proposed files.
   Nobody types file paths by hand; they warn nobody until the owner approves them.
3. **Finds past incidents' files on day one.** Run by hand once, it reads the repository's
   commit history, groups the files changed by the commits that name each Jira key, and
   proposes them to the sore spots Sore Spot knows. A team gets files for incidents that
   happened before Sore Spot was installed, with nothing to type, still approved by each
   incident's owner. Run live once on a fork of Wikimedia's `operations/puppet`: it read
   60,000 commits and proposed 19 files to their owners. The same run then counts the commits
   of the last 400 days that changed those files as past hits, so "times hit" is not zero on
   day one.
4. **Reports production deployments.** After a deploy job, it tells Sore Spot which work items
   reached production. Sore Spot writes the deployment into Jira's own deployment records,
   under this workflow's name and with a link to the run. Then the ordinary healing rule
   decides: a sore spot heals when every follow-up is done and deployed.

It runs on Node alone. There is no install step and no package: only `node:crypto`, `node:fs`,
`node:child_process` (to run `git`, in backfill mode) and `fetch`.

## Set it up

### 1. Pair a code host in Jira

A Jira admin opens **Apps → Sore Spot → Settings**. Under "The pull request check", choose
**GitHub repository**, name the repository as `owner/name` (the name the Action sends: this
repository, or the `repository` input for a fork or a mirror), and choose **Pair a code
host**. Jira shows two things, once:

- **the address**: Sore Spot's bridge, a long `https://` web address that ends in
  `?pairing=` and this pairing's id;
- **the secret**: 64 letters and digits. It is not shown again.

The secret is good for that one repository. Sore Spot refuses a request it signs that names
another repository, that says it comes from Bitbucket, or that is an answer (a GitHub account
is not a Jira account, so answers are given in Jira). Whoever can push to one paired repository
cannot speak for another. **New secret** renews one pairing alone, at the same address;
**Remove** retires it alone.

A site paired before pairings were per repository shows **Shared secret (all code hosts)**.
It keeps working for every repository and Bitbucket workspace that holds it, but any of them
could write anything, so it names no person (an answer sent with it is refused, and given in
Jira instead), each request is bound to the repository it names, and its deployment reports
heal a sore spot that names no repository only where a Jira admin allowed it. Pair each
repository on its own instead: pair it, update its two secrets, then remove the shared one.

### 2. Make two repository secrets in GitHub

In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository
secret**, and make:

| Secret name               | Value                 |
| ------------------------- | --------------------- |
| `SORE_SPOT_BRIDGE_URL`    | the address from Jira |
| `SORE_SPOT_BRIDGE_SECRET` | the secret from Jira  |

**Then a deployment secret, for the deploy job alone (recommended).** The check runs on every
pull request, so every branch's workflow can read `SORE_SPOT_BRIDGE_SECRET`: a branch that
edits its own workflow could use it to report a production deployment that never happened. So
in Jira, on the pairing's row, choose **Make a deployment secret**. Jira shows it once. In
GitHub, open **Settings → Environments → production** (make it if it is missing), limit its
**deployment branches** to the protected main branch, and add an **environment secret**
`SORE_SPOT_DEPLOY_SECRET` with it. A job that does not run in the `production` environment,
which a branch cannot do, never sees it.

From then on Sore Spot refuses a deployment signed with `SORE_SPOT_BRIDGE_SECRET` (or with
the old shared secret), and refuses
anything but a deployment signed with the deployment secret. The address is the same; the
deploy job only sets `bridge-secret` to the deployment secret (below). **New deployment
secret** retires the old one.

A GitHub pairing made now refuses every deployment until it has a deployment secret: the
check's secret never reports one. Only if the admin ticks **Allow the check's secret to report
deployments (not recommended)** when pairing does `SORE_SPOT_BRIDGE_SECRET` report deployments
too. A pairing made before this rule still reports deployments with its one secret, and
Settings warns on its row: "Any branch's workflow can report a deployment for this repository.
Make a deployment secret."

### 3. Add the workflow

> **Pin the action.** The examples use `@v1`, the release tag the Action will have. It is
> not published yet (the repository's `v1.0.0` tag predates the Action and has no `github/`
> folder), so for now pin a full commit SHA from `main`, such as
> `rogerjeasy/sore-spot/github@<40-character commit SHA>`: a SHA cannot move under you, and
> it is what GitHub's security guidance recommends for third-party actions. Avoid `@main`
> outside a trial: it follows every change.

Save this as `.github/workflows/sore-spot.yml`. It checks pull requests and sends a merged
pull request's files:

```yaml
name: Sore Spot

on:
  pull_request:
    types: [opened, synchronize, reopened, edited, labeled, unlabeled, closed]

permissions:
  contents: read
  pull-requests: write

jobs:
  check:
    if: github.event.action != 'closed'
    runs-on: ubuntu-latest
    steps:
      - uses: rogerjeasy/sore-spot/github@v1
        with:
          bridge-url: ${{ secrets.SORE_SPOT_BRIDGE_URL }}
          bridge-secret: ${{ secrets.SORE_SPOT_BRIDGE_SECRET }}
          mode: check

  fix-files:
    if: github.event.action == 'closed' && github.event.pull_request.merged
    runs-on: ubuntu-latest
    steps:
      - uses: rogerjeasy/sore-spot/github@v1
        with:
          bridge-url: ${{ secrets.SORE_SPOT_BRIDGE_URL }}
          bridge-secret: ${{ secrets.SORE_SPOT_BRIDGE_SECRET }}
          mode: fix-files
```

Then add a step at the end of the workflow that deploys to production:

```yaml
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    permissions:
      contents: read
      pull-requests: read
    steps:
      - uses: actions/checkout@v4
      - run: ./deploy.sh production

      # Only after the deploy succeeded.
      - uses: rogerjeasy/sore-spot/github@v1
        if: success()
        with:
          bridge-url: ${{ secrets.SORE_SPOT_BRIDGE_URL }}
          # The production environment's own secret: no branch can read it.
          bridge-secret: ${{ secrets.SORE_SPOT_DEPLOY_SECRET }}
          mode: deployment
          environment: production
```

To use the action from your own copy instead, copy this `github/` folder into your repository,
for example as `.github/actions/sore-spot/`, and write `uses: ./.github/actions/sore-spot`
after `actions/checkout`.

### 4. Propose past incidents' files (once, by hand)

Save this as `.github/workflows/sore-spot-backfill.yml`, then open **Actions → Sore Spot
backfill → Run workflow**. Run it first with **dry run** ticked to see what would be sent:

```yaml
name: Sore Spot backfill

on:
  workflow_dispatch:
    inputs:
      dry-run:
        description: Print what would be sent, and send nothing
        type: boolean
        default: true
      since:
        description: How far back to read
        default: 3 years ago

permissions:
  contents: read

jobs:
  backfill:
    runs-on: ubuntu-latest
    steps:
      # The whole history: backfill reads every commit since the date.
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: rogerjeasy/sore-spot/github@v1
        with:
          bridge-url: ${{ secrets.SORE_SPOT_BRIDGE_URL }}
          bridge-secret: ${{ secrets.SORE_SPOT_BRIDGE_SECRET }}
          mode: backfill
          since: ${{ inputs.since }}
          dry-run: ${{ inputs.dry-run }}
          # For commits that name another tracker, such as Wikimedia's "Bug: T216140":
          # extra-key-pattern: 'Bug: (T\d+)'
```

The job summary says first how many keys and files were sent to Sore Spot ("Sent to Sore Spot:
6 keys, 19 files"), how many of the keys Sore Spot knows, and what it did with them. The
history's busiest keys, their commits and their most changed files, follow in a collapsed
table: they are what the history holds, sent or not. Which keys were sent is never listed,
since a workflow's summary may be public and a key Sore Spot knows names an incident. A dry
run, or a run where Sore Spot knows none of the keys, shows the table open. Running it again
proposes nothing twice, and counts no past hit twice.

### 5. Make the check required (optional)

To hold the merge while an answer is needed, open **Settings → Branches** (or **Rules →
Rulesets**), protect the main branch, and require the status check named **check**. GitHub
offers required checks on public repositories on every plan; on a private repository it
needs a paid plan. Without it, the check still shows its result and comments.

### 6. Keep the workflow itself out of reach

A `pull_request` workflow runs from the pull request's branch. Whoever can push a branch to
the repository can edit `.github/workflows/sore-spot.yml` in that branch: skip the check, set
`fail-open`, or send a report of their own with the repository's secret. GitHub holds the
secrets back from pull requests from forks, not from branches of the repository itself. Where
the plan allows:

- add a `CODEOWNERS` rule for `.github/workflows/`, and require a code owner's review, so a
  change to the workflow needs someone who owns it;
- require the check through a **ruleset with required workflows** (Rules → Rulesets), so the
  workflow that runs is the one on the main branch, not the one in the pull request;
- make the pairing's **deployment secret** and keep it only as an environment secret of the
  protected `production` environment (Settings → Environments, deployment branches): once a
  pairing has one, Sore Spot refuses a deployment signed with the repository secret that every
  branch's workflow holds, so a branch cannot report a deployment. A pairing made now refuses
  deployments until it has one; on an older pairing without one, or one where an admin allowed
  the check's secret, any branch that can edit its workflow can;
- give each repository its own pairing, never the shared secret, so a leaked secret speaks
  for one repository only.

Sore Spot cannot see the workflow: it trusts what the repository's secret signs, within that
repository's reach.

## What each mode does

### `check`

- Reads the pull request's changed files, with renames, from GitHub, which lists up to 3,000.
  All of them are checked: Sore Spot reads 500 paths a request, so a large pull request goes in
  batches, one after another, and the replies are put back together (every card, and the worst
  result wins). A pull request with more files than GitHub lists is not checked and fails,
  saying so: part of a change never passes for the whole.
- Reads the Jira work item from the pull request's **title**, else its **branch**, as Jira
  does: `FERN-22 Faster payouts`, or `fern/FERN-22-payouts`. Upper case, as Jira writes keys.
  The `keys` input overrides it.
- Writes or updates **one** comment, found again by a hidden marker, and only among comments
  the action's own token wrote (`github-actions[bot]` with the workflow's token): a marker
  pasted into someone else's comment is ignored. When a card narrows (an incident restricted
  later, the pairing made public), it deletes that comment, and with it GitHub's history of
  its edits, and writes a new one, so the story it showed is not left in the edit history.
  It reads, in order: the result; how to
  answer, when an answer is needed; then one collapsed block a sore spot, whose line gives the
  incident's key, date and title and whether it is answered, and which holds what happened,
  what to watch for, the follow-ups still open (one short list: key, title, days open, owner
  or not, times hit, tasks waiting) and the answer given. Everything from Jira is plain text:
  no markup, links or mentions. No person is named, since a pull request may be public: an
  owner is "has an owner", and a risk is accepted by "a person". The work item's link is
  shown only when it is on an `atlassian.net` site. A sore spot of a restricted incident
  shows only whom to ask. While the pairing's "This repository is public" is on, as it is by
  default, every sore spot says instead that its details are kept in Jira because the
  repository is public, with the work item to open and whom to ask, and no word of the
  incident: turn it off in Jira, under Settings, for a private repository to get the cards
  in full.
- **An agent's pull request is checked as an agent's.** The check is an agent's when the
  pull request has the label `agent`, or when any of these names a known coding agent:
  - the account that opened it: `Copilot`, `copilot-swe-agent[bot]`,
    `devin-ai-integration[bot]`, `claude[bot]`, `chatgpt-codex-connector[bot]`, `cursor[bot]`,
    `openhands-agent`, `google-labs-jules[bot]`, `sweep-ai[bot]` and a few more;
  - on any of its commits, the author's or committer's account, or the name and address
    they signed with (such as `Cursor Agent <cursoragent@cursor.com>`, `noreply@anthropic.com`,
    a bot's `@users.noreply.github.com` address, or a name ending in `(aider)`);
  - on any of its commits, a `Co-authored-by:` trailer (Claude, Copilot, Cursor, Devin,
    Codex, Aider, Gemini, Jules, OpenHands or Sweep).

  Then at a "hands off" level only a person's change may merge, and an agent's answer still
  needs a person to confirm it. Names are matched whole: a person called Jules, a name only
  mentioned in a message, or a person as co-author, does not count. **Known automation, not
  agents:** `dependabot[bot]`, `renovate[bot]` and `github-actions[bot]`; their pull requests
  count as a person's unless a commit names an agent. Any other bot that opens a pull request
  is one Sore Spot does not know, so the log says so and, at a "hands off" level, only a
  person may merge it; label its pull requests `agent`, or ask for the bot to be added to the
  lists in `src/agentNames.mjs`. Reading the commits needs `contents: read`, which
  the workflow above gives. It fails closed: if GitHub refuses, or the pull request has more
  than the 250 commits GitHub lists, the log says so and, at a "hands off" level, only a
  person may merge it. Adding or taking off the label checks again (`labeled`,
  `unlabeled`). An agent that works under a person's own account and leaves no trace in its
  commits is not recognised: label its pull requests `agent`. An agent that commits without a
  trailer, a label or an agent account is treated as a person.

- **Sends the pull request's number and head commit.** An answer given in Jira while this
  pull request's check waits is kept for this pull request: another pull request named after
  the same work item is asked again, and its card says "This is a different pull request from
  the one answered". On an agent's pull request, or one whose maker cannot be told, the answer
  stands only at the head commit a person stood behind: a new commit after the confirmation
  asks again ("New commits since this answer was confirmed: a person confirms again."), and
  the person confirms again at the current head in Jira. On a person's pull request a new
  commit is not asked again for that reason. When two pull requests of one work item wait at
  once, the Jira panel asks which one the answer is for. A large pull request sent in batches
  stops waiting only once every batch of its head commit has passed. If Sore Spot cannot note that this pull request
  waits, it refuses the check, which fails even with `fail-open`: run it again.
- **Fails the step** when the check does not pass: an answer is needed, or the change waits
  for a follow-up. It passes otherwise.
- **How to answer:** in Jira, on the Sore Spot panel of the work item the pull request names.
  The comment links to it. A GitHub account is not a Jira account, so the answer is given in
  Jira, by a named person. Then **re-run the job**: re-running checks again. Editing the title
  or pushing a commit checks again too.
- **Waiting for a confirmation.** An agent's answer needs a person to confirm it in Jira. With
  `wait-for-confirmation: 10` (minutes, at most 30), a check whose answers are all given and
  wait only for that confirmation does not fail at once: it asks Sore Spot again every 30
  seconds, with the same check freshly signed, writing one line to the log each time, and
  passes by itself once a person confirms. The comment says so. When the time runs out it
  fails, and the comment says to re-run the job once someone confirms. It needs no other
  secret and no GitHub token. It asks at most 60 more times a run (one request every 30
  seconds; a large pull request's batches are spread out, so the rate stays the same), and a
  repeated check records nothing new, so waiting adds no pressure to any sore spot. The job
  holds a runner while it waits; give the workflow a `concurrency` group per pull request so a
  new push cancels a waiting run:

  ```yaml
  concurrency:
    group: sore-spot-${{ github.event.pull_request.number }}
    cancel-in-progress: true
  ```

- **It fails closed.** When Sore Spot refuses the request (any 4xx, a pairing it does not
  accept included) or sends a reply that cannot be read, the check fails, even with
  `fail-open`. When no connection to Sore Spot could be made at all (an unknown host, a
  refused connection, an unreachable host or network, a connect timeout), or no secret reaches
  the run, the check fails too, unless the workflow sets `fail-open: true`; then it passes. A
  5xx, no reply in 15 seconds, or a connection dropped after it was made is followed by a small
  signed ping: if Sore Spot answers it, Sore Spot is up and the check fails ("Sore Spot is up
  but could not check this change"); only a ping with no answer (no connection, a 5xx or no
  reply in time) lets `fail-open` pass it. Either way the comment says plainly that nothing
  was checked. The bridge's address never appears in the comment or the
  log.

### `fix-files`

- Runs on a merged pull request. Sends the files it left in place (the new path of a rename,
  never a deleted file) and every work item key named in the title and the branch.
- Sore Spot proposes them to the sore spot of a named incident, or of the incident a named work
  item fixed. The incident's owner approves them at review, and is told in a Jira comment.
- It never fails the workflow.

### `backfill`

- Run it by hand (`workflow_dispatch`) after `actions/checkout` with **`fetch-depth: 0`**. A
  shallow checkout is refused, and says so.
- Reads `git log` since `since` (default `3 years ago`), newest first, at most `max-commits`
  (default 5,000). A merge commit counts with what it brought in, so "Merge pull request #12
  from acme/FERN-15-fix" names the pull request's files.
- Takes the Jira keys each commit message names. A key is two or more capitals and digits, a
  dash and a number: `FERN-15`, never `UTF-8`, `SHA-256`, `ISO-8601` or `CVE-2021-44228`. With
  `extra-key-pattern` (a regular expression with one capture group) it also takes another
  tracker's ids.
- Keeps only files still in the repository, and leaves out vendored, built and minified
  code, images, and anything matching `ignore`. A commit naming more than five keys, or
  changing more than 200 files, says nothing about one incident and is left out.
- **Never the files the whole repository shares.** A fix's commit often touches them in
  passing, and a sore spot on them would warn every change. They are listed in one place,
  [`src/fixFileRules.mjs`](src/fixFileRules.mjs), which Sore Spot reads too, for merged pull
  requests and past commits alike:
  - at the root: `CONTRIBUTORS*`, `AUTHORS*`, `LICENSE*`, `COPYING*`, `NOTICE*`,
    `CHANGELOG*`, `CHANGES*`, `HISTORY*`, release notes, `README*`, `CONTRIBUTING*`,
    `CODE_OF_CONDUCT*`, `CODEOWNERS` (a component's own README, below the root, is kept);
  - lock files anywhere: `*.lock` (`yarn.lock`, `Gemfile.lock`, `poetry.lock`, `Cargo.lock`
    and the rest), `package-lock.json`, `pnpm-lock.yaml`, `go.sum`;
  - lint and format settings anywhere: `.rubocop.yml`, `.eslintrc*`, `.prettierrc*`,
    `.editorconfig`, `.pre-commit-config.yaml`, `tox.ini`, `setup.cfg`, `.gitignore` and
    the like;
  - CI: `.github/**`, `.gitlab-ci.yml`, `Jenkinsfile`, `.travis.yml`, `.circleci/**`,
    `.pipeline/**`, `zuul.d/**` and the like;
  - tooling folders at the root: `rake_modules/**` (operations/puppet's Rake tasks),
    `.husky/**`, `.vscode/**`, `.idea/**`, `.devcontainer/**`.

  An incident that really sits in one of them (a broken CI pipeline) is named at review by
  a person; files an agent reports by name are taken as they are.

- **No umbrella tasks.** A key named by more than 50 commits is a tracking task or an epic,
  not one fix: its files are the repository's churn. Nothing is proposed for it, and the
  summary says so: "T349619: 595 commits — an umbrella task, no files proposed."
- **Ten files a key.** A key proposes at most the 10 files its commits changed most. The
  summary says how many were left out, and the table shows "10 of 23".
- **Keys first.** A long history names thousands of keys, and Sore Spot knows a few. So the
  action first sends the keys and ids alone, 2,000 a request, and Sore Spot answers which of
  them name a sore spot this pairing may speak of. The log and the job summary say "N of M
  keys are known to Sore Spot": counts only, since a workflow's log may be public. A Sore
  Spot too old to check keys first gets every key, as before, and the log says so.
- Then sends each known key with its 10 most often changed files, 25 keys a request, signed.
  When Sore Spot cannot be reached it tries three times, waiting longer each time; when Sore
  Spot refuses, it stops, and the step fails.
- **What Sore Spot does with it.** A key that is an incident Sore Spot knows, the incident's
  fix, or its follow-up proposes the files to that sore spot. Another tracker's id counts only
  when it stands in the summary of one of those work items: Sore Spot never looks it up
  elsewhere. The files arrive as proposed files, exactly like a merged pull request's: they
  warn nobody until the incident's owner approves them in the review, and the owner is told in
  one Jira comment per incident. A healed or retired sore spot takes nothing, and keys Sore
  Spot does not know are ignored. The reply is counts only: keys seen, matched, files
  proposed, ignored.
- **Hits from history.** Once the files are sent, it reads `git log` again for the last
  `history-days` days (default 400, at most 1,000; `0` turns it off) and keeps the commits
  that changed one of the known keys' files, other than the fix commits themselves (those
  naming a known key), merge commits and commits changing more than 200 files. For each, it
  sends only the commit's id, its time, an HMAC-SHA256 of its author's email keyed with the
  pairing secret (`bridge-secret`), so nobody without it can test a guessed email, and which of the known files it changed: never a name, an email or a
  message. 500 commits a request. Sore Spot hashes the author again with the site's secret and
  records one hit, marked "history", on each open sore spot of that repository whose approved
  or proposed places hold the file, counted once per commit however often backfill runs. It
  never makes a sore spot or approves a file. A commit before the incident, or after Sore Spot
  first saw a change hit that sore spot live, is not counted, so a checked pull request never
  counts twice. Pressure then counts these hits in its 30-day window like any other, and
  "by N people" counts their hashed authors. The job summary says counts only: "Counted 36
  past changes to the files of 6 known fixes since 2025-11-12."
- `dry-run: true` prints the table and sends nothing, not even the keys, so it needs no
  secret; it says that the keys were not checked against Sore Spot.

### `deployment`

- Reports that this run deployed to an environment. Use it after the deploy, with
  `if: success()`.
- **Which work items:** the `keys` input, else, for each shipped commit (the pushed ones, or
  the head commit), the merged pull requests GitHub says it came from (one `GET
commits/{sha}/pulls` a commit; a push lists at most 20 commits): every key of their title
  and branch. A commit with no merged pull request names only the keys its subject starts
  with ("FERN-15 ...", "[FERN-15] ...", "FERN-15: ..."): "FERN-16: raise the pool (see
  FERN-15)" shipped FERN-16 alone, and a key in the body names nothing. A merge commit "Merge
  pull request #12 from acme/FERN-15-fix" names its pull request. On a `pull_request` event
  the pull request's own title and branch count. Every key is sent, ten to a signed request.
  The action does not read the commits between this deployment and the last one: a release
  built from many merges on a `workflow_run` or manual trigger names only its own commit's
  pull requests, so list the release's keys in `keys` there.
- **Reverts take a fix back.** A change is a revert when its title or subject starts with
  Revert, Back out, Undo or Roll back, when its body says "This reverts commit", or when it is
  a pull request GitHub's Revert button made (branch `revert-12-...`) or that pull request's
  merge commit. The shipped commits are read oldest first, the head commit last, and the
  newest mention of a key decides: a key named and then reverted is not reported as deployed;
  reverted and then named again, or put back by a revert of the revert or git's `Reapply
"..."`, is. A key named only by reverts is reported as **rolled back**, even with `state:
successful`, and the log says how many, never which. Sore Spot then takes back that
  repository's latest reported deployment of the follow-up, and its sore spot opens again. It
  refuses the rollback when none is on record, or when a later deployment came from another
  source. With `state: rolled_back`, every key is reported as rolled back. The `keys` input
  is taken as it is.
- **Environment:** `environment` is its name (default `production`). Its type is
  `environment-type`; left out, an environment named `production`, `prod` or `live` is
  production, and any other name is unmapped. **Only production heals**: for anything else,
  Sore Spot records nothing and says so.
- **What Sore Spot accepts.** The report is taken only for a work item that is an approved
  follow-up of a sore spot. It is refused when that sore spot's approved places name another
  repository. Each run is recorded once: running the job again records nothing new. The work
  item still has to be done in Jira before its sore spot heals: the report never moves it.
- **How it is labelled.** Jira's deployment record, the card and the sore spot's history say
  "Reported by GitHub Actions, acme/app workflow Deploy run 42", with the run's link. Never a
  person's name, and never "by hand".
- **Rollbacks.** Set `state: rolled_back`, and, if you know it, `rollback-of-run` to the id of
  the run whose deployment it takes back (the number in that run's address,
  `.../actions/runs/<id>`). With it, Sore Spot takes the rollback only when the latest
  deployment on record is this repository's report of that run; without it, only when the
  latest is a report from this repository. A rolled-back follow-up no longer counts, and its sore spot opens again.
- It never fails the deploy. What Sore Spot refused, or could not hear, is a warning.

## Inputs

| Input                   | Default               | What it is                                                    |
| ----------------------- | --------------------- | ------------------------------------------------------------- |
| `bridge-url`            |                       | The address from Jira's pairing. Keep it as a secret.         |
| `bridge-secret`         |                       | The pairing's secret; for deployment, its deployment secret   |
| `mode`                  | `check`               | `check`, `fix-files`, `deployment` or `backfill`              |
| `environment`           | `production`          | For `deployment`: the environment's name                      |
| `environment-type`      | from the name         | `production`, `staging`, `testing`, `development`, `unmapped` |
| `state`                 | `successful`          | For `deployment`: `successful` or `rolled_back`               |
| `rollback-of-run`       |                       | Optional, for a rollback: the id of the run it undoes         |
| `keys`                  |                       | Jira keys to use instead of the ones read from GitHub         |
| `fail-open`             | `false`               | For `check`: pass when Sore Spot is down, never on a refusal  |
| `wait-for-confirmation` | `0`                   | For `check`: minutes (at most 30) to wait for a confirmation  |
| `repository`            | this repository       | The name Sore Spot knows it by, for a fork or a mirror        |
| `since`                 | `3 years ago`         | For `backfill`: how far back to read, as git reads it         |
| `max-commits`           | `5000`                | For `backfill`: at most this many commits                     |
| `ignore`                |                       | For `backfill`: more globs to leave out, beyond the defaults  |
| `extra-key-pattern`     |                       | For `backfill`: another tracker's ids, such as `Bug: (T\d+)`  |
| `history-days`          | `400`                 | For `backfill`: days of past hits to count (at most 1000)     |
| `dry-run`               | `false`               | For `backfill`: print what would be sent, and send nothing    |
| `github-token`          | `${{ github.token }}` | Reads the pull request's files and writes its comment         |

Outputs, for `check`: `passes` (`true` or `false`) and `outcome` (`nothing`, `note`,
`answer_needed`, `waiting`, `cure`, `hands_off`, or `not_checked`).

## A fork or a mirror

Sore Spot matches a change to its sore spots by repository and path. It knows a repository by
the name its places were recorded with, such as `wikimedia/operations-puppet`. A workflow in a
fork (`ada/operations-puppet`) or a mirror runs under another name, so its pull requests would
match nothing. Set `repository` to the name Sore Spot knows:

```yaml
- uses: rogerjeasy/sore-spot/github@v1
  with:
    bridge-url: ${{ secrets.SORE_SPOT_BRIDGE_URL }}
    bridge-secret: ${{ secrets.SORE_SPOT_BRIDGE_SECRET }}
    mode: check
    repository: wikimedia/operations-puppet
```

Every request then names `wikimedia/operations-puppet`: the check, a merged pull request's
files, and a deployment. GitHub is still asked about the fork itself, and a deployment's link
still points at the fork's run. A deployment is refused when a sore spot's places name another
repository, so set the same name in the deploy workflow too.

## What crosses, and what does not

- Every request is signed with the pairing secret: an HMAC-SHA256 of the timestamp, a dot and
  the body, in the headers `x-sore-spot-timestamp` and `x-sore-spot-signature`. The header
  `x-sore-spot-pairing` names the repository's own pairing, read from the address. Sore Spot
  refuses a request with a wrong signature, one older than five minutes, one it has seen
  before, and one a repository's secret signs for another repository.
- No person crosses: a GitHub user is not an Atlassian account, so no account is sent. Sore
  Spot reads as the app, and each limited sore spot takes its restricted form.
- A deployment's reply is counts only, because a public repository's logs are public.
- A pull request from a fork gets no secrets. The action then sends nothing. The check fails,
  saying nothing was checked, unless the workflow sets `fail-open: true`.

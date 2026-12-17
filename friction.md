# Friction

Sore Spot is built and tested on free plans only, and no paid plan will be bought. This file
lists each feature that needs a paid plan or paid usage, what Sore Spot does without it, and
how far it was tested. It also lists the other obstacles met while building, so a reviewer
knows which gaps come from the platform and which from the code.

## Needs a Premium plan

### Bitbucket Premium: a merge check that blocks

- **What needs it:** marking a custom merge check "Required", so that a failed check stops
  the merge. Bitbucket says: "Upgrade to premium to allow failed checks to prevent merges."
- **Without it:** the Sore Spot check still runs on every push and before a merge, and shows
  its result on the pull request ("Did not pass: this change waits for FERN4-12"). It is
  advisory: a person can still merge.
- **Tested:** on Bitbucket Free, workspace `fernhill`, repository `fernhill/tickets`, pull
  requests #1 (held) and #2 (passed). The blocking itself has never been seen.

### Bitbucket Premium: one check for a whole workspace or project

- **What needs it:** adding a custom merge check at workspace or project level. Bitbucket says:
  "Upgrade to premium to add checks at the workspace and project level."
- **Without it:** "Sore Spot" is added to each repository by hand, under Repository settings,
  Custom merge checks. The pairing itself is per workspace and is unaffected.

### Jira Service Management Premium: major incidents

- **What needs it:** the "Major incident" field. Setting it on the development site failed with
  "invalid license type".
- **Without it:** Sore Spot reads the field where the site has it
  (`src/backend/jira/issueFacts.ts`), and ranks a major incident above every priority. Where
  the field cannot be set, no incident is major, and severity comes from priority alone.
- **Tested:** only by reading the code. No major incident has existed on the development site.

## Needs paid usage

### Rovo credits: the Rovo agent

- **What needs it:** running the Sore Spot Rovo agent. Rovo is turned on for the development
  site, but the organisation (Jira Free) has no Rovo credits left, so the agent cannot answer.
- **Without it:** the same check, cure brief and answers are reached through the Sore Spot
  screens, the MCP tools, the Automation action and the pull request check, which share the
  agent's code paths.
- **Tested:** not on the development site, which has no credits. On a freshly provisioned demo
  site with Rovo (6 December 2026), the agent ranked the site's follow-ups, checked a change
  for FERN-29 and recorded an answer that waits for a person ([docs/verification.md](docs/verification.md)).

### Forge LLM: the model drafter

- **What needs it:** Y3, the drafter that writes a first "What happened" and "Watch for" for an
  owner to edit. Forge LLM calls have no free allowance; they count as usage billed to the
  developer space past Forge's free tier.
- **Without it:** an owner writes the card's words by hand. Under Settings the drafter can be turned
  off, and it makes at most three drafts per sore spot (the default cap) with the smallest model class.
- **Tested:** end to end on the development site, within the usage so far.

## Other friction (no plan fixes these)

- **Two Atlassian accounts.** Jira and the Forge apps belong to one Atlassian account;
  the Bitbucket workspace is owned by a second one. The first account was added to the
  workspace's admin group so that it can install and pair.
- **A development app opens only for its owner in Bitbucket.** Bitbucket asks each person to
  "Allow access" before it shows a Forge app's card or settings page, and while the app is in
  development only its owner may allow it. Everyone else sees "You don't have access to this
  app." The merge check itself runs for everyone. Sharing the app through the developer
  console would lift this.
- **Losing "Runs on Atlassian".** The pull request check needs a public web trigger in the Jira
  app, so the Jira app is no longer eligible for the badge. This was chosen on purpose.
- **Exposing tools to MCP clients** needs an organisation admin to click "Enable tools" in
  Atlassian Administration. It is a person's decision, so it was left to the owner.
- **Bitbucket Pipelines needs two-step verification** on the account before it can be turned
  on. It was not turned on, so no pipeline reports deployments to Jira here: production
  deployments come from Sore Spot's own test pipeline, recorded by hand. Those still reach the
  Teamwork Graph, which is how the chain (E2) was read with a merged pull request and a
  production deployment. Bitbucket Pipelines still has not reported one; a real pipeline's
  deployment was first seen healing a sore spot through the GitHub Action (16 December 2026,
  see docs/verification.md).

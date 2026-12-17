# Sore Spot privacy policy

Sore Spot is a Forge app for Jira and Jira Service Management, with a companion Forge app
for Bitbucket. Both run entirely on Atlassian's Forge platform. This page says what they
read, what they keep, and where it stays.

## What Sore Spot reads

- Incidents in the site's Jira and Jira Service Management, the work items linked to them,
  and the deployment records Jira holds for those work items.
- The Teamwork Graph's pull requests and deployments for an incident's fix and follow-ups,
  read as the person looking at them, so it shows only what that person may already see.
- In Bitbucket, where the companion app is installed and paired: a pull request's title,
  branch and changed file paths. It never reads file contents.
- From the GitHub Action's backfill, run by hand in a team's own workflow: the Jira keys past
  commits name, the file paths those commits changed, and then, for the files of the fixes
  Sore Spot already knows, the past commits that changed them ("hits from history"). For each
  such commit the Action sends only its id, its time, a one-way hash of its author made in
  the workflow (an HMAC-SHA256 keyed with the pairing secret the workflow already holds, so
  nobody without that secret can test a guessed email against it, even on a public
  repository), and which of those already-known file paths it changed. Never the author's name or email, the commit message, or file contents.

## What Sore Spot keeps

In the app's own Forge SQL database and Forge storage, on the site where it is installed:

- the words an incident's owner approves for a card, and the file paths of the code it
  concerns;
- the answers people and coding agents give to a card, and the decisions recorded in the
  app (approvals, acceptances, renames);
- Atlassian account IDs and display names, as Jira gives them, of the people who own,
  approve, answer, report or decide, so each record says who stood behind it;
- incident and work item keys, titles, statuses and dates, copied from Jira so the board
  can count them;
- the app's settings;
- with each answer, which of a sore spot's recorded files or services it was given for.

Where a pull request's author is not an Atlassian account, such as a GitHub user, Sore Spot
keeps only a one-way hash of their login, salted per site, to count distinct people; never
the login itself. A past commit's author arrives already hashed by the Action, and is hashed
again with the site's salt before it is kept, the same way. Each past commit is kept as one
hit, with its id, its time and the known file it changed.

Sore Spot keeps no passwords, email addresses, or contents of source files.

## Where it goes

Nowhere outside Atlassian, except the check result a team's own GitHub Action asks for
(below). Sore Spot sends no data to any server of its own or of a third party. The Jira app
talks to the optional Bitbucket app and GitHub Action only through a signed Forge web
trigger, which Atlassian hosts, with one secret per paired repository. Where a team adds the
GitHub Action, the check writes a comment on the team's own pull request. By default every
card there, and on a Bitbucket pull request, gives only the incident's key and whom to ask,
never the incident's story. Only a pairing for one GitHub repository has the setting "This
repository is public", on by default: a Jira admin can turn it off for a private repository,
and then that repository's comments carry the cards' approved words in full, as plain text; a
sore spot of a restricted incident still says only whom to ask. A Bitbucket workspace and the
site-wide secret cover many repositories, so they always send the short form (the site-wide
secret also names no person: an answer sent with it is refused, and given in Jira; pair each
repository on its own instead), and a public
repository's comment names the Jira work item by its key, without the site's address. An answer
given in Jira counts toward the check on a short card, but its words, and the work it waits
for, are not sent. GitHub keeps every edit of a comment in its history, so when a card
narrows (an incident restricted later, or a repository's pairing made public) the Action
deletes its old comment, history and all, and writes a new one instead of editing it. A
comment keeps, hidden, a short hash of each sore spot it shows in full, never its id. A
deployment report gets counts back, nothing more. The optional first draft of a card's words
is written by Forge's own language model, which Atlassian hosts. Sore Spot has no analytics
or tracking.

## Logs

Like every Forge app, Sore Spot writes app logs that Atlassian holds. The vendor uses them
only to troubleshoot. They record which operation failed and its error, sometimes with a
work item key, not the words of cards or answers. A site admin can turn off the vendor's access to these logs,
or view and download them, from admin.atlassian.com.

## How long it stays

Records stay while the app is installed, because a sore spot's history is the point of the
app. A Jira admin can remove the sample world from inside the app. When the app is
uninstalled, Atlassian deletes its storage under Forge's data retention rules.

## Contact

Questions or requests: open an issue at https://github.com/rogerjeasy/sore-spot/issues.

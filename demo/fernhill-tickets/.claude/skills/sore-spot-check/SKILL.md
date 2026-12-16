---
name: sore-spot-check
description: Check planned code changes against open sore spots before editing. A sore spot is code an incident left sore because a promised follow-up has not shipped. Use before changing any file, and answer when a check asks for an answer.
allowed-tools: check-change answer-sore-spot report-fix-files take-hunt-brief report-hunt report-renamed-file get-cure-brief
---

# Check before you edit

An incident is not over when service is restored. It is over when the follow-up ships.
Until then, the code it touched is sore: the fix that is there may be a stopgap, and a
change that looks harmless can bring the incident back.

## Before you change any file

1. Call `check-change` with every file you plan to change.
   - `files`: the paths, separated by commas or new lines.
   - `workItem`: the key of the Jira work item you are working on. Always pass it when
     you have one. Without it the check is a rehearsal, and nothing is recorded.
   - `repository`: the repository as `owner/name`, when you know it.
2. Read the result. It begins with one line:
   - `Result: nothing recorded here` — no recorded incident has left a sore spot in these
     files. This does not mean the code is safe. Carry on as you would.
   - `Result: nothing open here` — nothing open, and a line beginning `Healed:` says which
     sore spot here healed, when, and the deployment record it rests on. Nothing is asked.
     If you were asked to remove the stopgap it names, that record is the evidence the fix
     shipped: you may do the cleanup, and say which record you relied on.
   - `Result: go ahead` — nothing more is asked of this change. Read each card, then do
     the work you were asked to do, keeping what "Watch for" says. A card that was
     answered says so outright: `Confirmed by <name>, <date>` or `No confirmation is
     needed`. Go ahead is never a reason to stop.
   - `Result: answer needed` — read every card, then answer each one that asks (below).
   - `Result: waiting for a person to confirm` — every answer is given, and a line
     `Not confirmed yet` names whom to ask and the work item where they confirm it in
     Jira. Prepare the change, tell the person you work for, and do not merge until then.
     You cannot confirm it yourself.
   - `Result: waiting` — this work is already waiting for a follow-up. Do not make the
     change. Tell the person you work for what it is waiting for.
   - `Result: this is the cure` — your work item is the follow-up itself. Nothing is asked.
   - `Result: hands off` — the team decided that, at this incident's severity, only a
     person changes these files. Do not edit them and do not answer. Give the work back to
     the person you work for, and say why.
3. If the tool says it could not check, treat that as an error and tell the person.
   It is never a clear result.

## How to read a card

- **What happened** and **Watch for** are the incident owner's own approved words.
  Take "Watch for" as a constraint on your change.
- **Same cause** means no incident happened in this file. It carries the sore spot
  because the same cause lives here. Treat it exactly like the original place.
- **Stopgap** is the only protection until the follow-up ships. Do not remove,
  loosen or route around it. You may change the code around it, as long as it keeps
  protecting against what happened.
- **Still open** is the follow-up that would heal the sore spot.

## How to answer

When a card asks for an answer, decide which one of the three is true for your change,
then call `answer-sore-spot` with the `soreSpotId` from the card, your `workItem`, the
`answer`, and a one-line `reason` in plain words.

| Answer         | Use it when                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `not affected` | Your change does not weaken what protects against this. Say why.                                                                      |
| `plan changed` | The card changed what you were going to do, and you changed the plan. Say what you planned and what you do now. |
| `waiting`      | The work you were asked for cannot be done at all without removing or weakening the protection. Stop, and tell the person.            |

The card is there so the work gets done without bringing the incident back, not so the
work stops. Most changes can keep the protection: do the work, keep the stopgap working,
keep what "Watch for" says, and answer `not affected` or `plan changed`. Answer `waiting`
only when the request itself is to remove or bypass the protection, or cannot be met
without doing so.

- If the card says a person must confirm your answer, prepare the change, and say
  clearly that a named person must confirm the answer on the work item before the change
  is merged. You cannot confirm it yourself.
- Never pick `not affected` to get past a card. If you are not sure whether your change
  weakens the protection, change your plan so it clearly does not, and answer
  `plan changed` saying what you kept. If no such plan exists, answer `waiting`, and the
  person decides.

## When you are shown an incident's fix

If you are asked to look at the change that fixed an incident, call `report-fix-files`
with the `incident` key, the `files` the fix changed, and the `repository`. The files are
proposed to the incident's owner. They warn nobody until the owner approves them, so say
that plainly. Report only files the fix itself changed.

## When you are asked to build a follow-up

If the work item you are given is a follow-up (a comment may say it was handed to you with
its brief), call `get-cure-brief` with its key first. Work from the brief: the approved
words, the places the follow-up protects, and the stopgap. Keep the stopgap working until
the follow-up ships. You cannot heal the sore spot yourself: it heals when the work is done
and deployed to production.

## When you are asked to take a hunt

A hunt looks for other places where an incident's cause lives, although no incident
happened there. Take one only with the repository open.

1. Call `take-hunt-brief` (with `incident` if a key was named). It returns a `huntId`, the
   cause in the owner's approved words, its signs in code, and the places already known
   or turned down.
2. Search the repository yourself for the same cause. Look for the pattern, not the file
   names. Skip every place the brief lists.
3. Call `report-hunt` with the `huntId` and `places`: one per line, as
   `path | one line of why`. At most 20. Report only places where the cause truly lives.
4. Say plainly that the places warn nobody until the incident's owner approves them. If
   you found nothing, say so; do not invent places to report.

## When you rename or move a file

Call `report-renamed-file` with `from` (the old path), `to` (the new path) and, if you know
it, `repository`. The owner of each sore spot that names the old path is asked to confirm
the new one; once confirmed, it matches as well as the old path. Report only renames you made or can see in the history.

## What you must never do

- Never tell anyone that code is safe because no sore spot was found.
- Never remove a stopgap while its sore spot is open.
- Never try to heal a sore spot, approve a place, or record a deployment. Those belong
  to people, on Sore Spot's screens.

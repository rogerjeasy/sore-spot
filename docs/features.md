# Sore Spot: every feature, in detail

The README is the short version for judges and first-time readers. This page keeps the full
reference: every place Sore Spot shows up, what happens when a follow-up ships, the extras,
the pull request check, how it is built and how to run it.

## Words

Every screen uses these six words, and no other name for the same things. Start here lists
them under **More** (`WORDS_USED` in `src/shared/wordsUsed.ts`).

- **Sore spot**: code an incident touched. It stays marked until the incident's follow-up is
  deployed to production.
- **Follow-up**: the work item agreed after an incident to remove its cause for good.
- **Stopgap**: the quick fix that holds until the follow-up ships.
- **Hit**: a change, by a person or an agent, checked against a sore spot's files. Hits rank
  the follow-ups ("Times hit (30 days)").
- **Review**: a person reviews a new sore spot's words ("Review 4 new sore spots"), and
  approves the files a fix changed ("Approve files for 3 incidents"), before either warns
  anyone. The two are never called by one name.
- **Healed**: the follow-up is deployed to production, so its sore spot stops warning.

The Wikimedia sample is called **Wikimedia's public record** everywhere.

## Where it shows up in Jira

| Place                         | Forge module                                     | What it is for                                                                                                                                                     |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Apps → Sore Spot              | `jira:globalPage`                                | Start here, Follow-ups (the ranking, called the board below), Check a change, the review of a sore spot, why a follow-up ranks, Settings                           |
| A work item's side panel      | `jira:issueContext`                              | A one-line verdict, then the cards for this work, its answer, what it waits for. Only on marked work items; a lozenge on the collapsed header says what applies    |
| Two number fields             | `jira:customField`                               | "Times hit (30 days)" and "Work waiting", to sort by cost. Empty on linked incidents and alerts                                                                    |
| A Jira dashboard              | `jira:dashboardGadget`                           | "What hurts most": the board's first rows and the published rule. One setting, "Which records" (below)                                                             |
| Jira's own deployment records | `devops:deploymentInfoProvider`                  | Deployments a paired pipeline reports, or recorded by hand on sample data (on real work only if a Jira admin allows it)                                            |
| Rovo                          | `rovo:agent`, `action` × 7                       | "Which unfinished follow-ups cost the most?", "I am about to change a file. What should I know?"                                                                   |
| Outside coding agents         | `rovo:mcp`, `rovo:skill`                         | The same seven tools over MCP, and a skill (using four of them) that tells an agent to check first                                                                 |
| Automation                    | `automation:actionProvider`, `action`            | The eighth `action`, "Tell Sore Spot a deployment succeeded": the pulse looks at one work item now                                                                 |
| Forge's model                 | `llm`                                            | An optional first draft of a card's words, which the owner adopts or ignores                                                                                       |
| Teamwork Graph                | `requestTeamworkGraph`, as the viewer            | The chain at review: pull requests and deployments of the fix and follow-ups, kept as a dated copy. Sample work items too: their deployments are real Jira records |
| Settings → Apps               | `jira:adminPage`                                 | How this site marks incidents and follow-ups, when an answer is asked, how far an agent may go alone                                                               |
| The pull request check        | `webtrigger` (signed), plus the `bitbucket/` app | A Bitbucket merge check and pull request card that ask the same check, through a paired bridge                                                                     |
| Background                    | `trigger`, `scheduledTrigger`, `consumer`, `sql` | Events, a five-minute pulse, a daily sweep, an optional weekly summary, a job queue, Forge SQL                                                                     |

The gadget's one setting, **Which records**: this site's own (the default, which shows the
public sample until the site has records of its own), this site's only, or the public sample.
Jira asks for it to be saved once, when the gadget is added. The ranking rule is the same
either way. A gadget set to the sample on a site with records of its own says so on its face,
and how to change it. Each row carries one short reason from the same rule: "Above WMR-11 by
age only", "Above WMR-16 on hits: 10 against 2".

States have one set of colours on every screen: open red, waiting yellow, healed green,
proposed grey. A proposed sore spot is called **To review** everywhere a person reads it.

The app's four pages are UI Kit tabs: **Start here**, **Follow-ups**, **Check a change** and
**Settings**. Start here alone carries the promise in one quiet line under them; the other tabs
open straight on their card, with no title that repeats the tab, each card the page's full
width. A sore spot's review and a follow-up's "why it ranks" open under Follow-ups.

Settings is two cards, because it saves two ways: **Rules**, five sections saved together by
one button, **Save rules**, and **Pull request check**, the pairings and each repository's
choices, where each change saves as it is made. Each card's lead says which. A page that sends the reader to pairing opens Settings with the
second card first.

Small text inside a grey (sunken) box, such as **Ship this next** or a ready-made check, takes
the normal text colour: grey on grey was too faint.

The board (the Follow-ups page) opens with **Ship this next**: the first follow-up, one line
saying why it ranks first, computed from the published rule ("Labelled Low, yet changes hit
its code 9 times in 30 days, more than any other follow-up."), its facts in one line that
leave out that measure and any count at zero, so each fact is said once ("3 years past its
4-week target · open 3 years · labelled Highest"), and **Why it ranks first**,
which opens why it ranks and what it costs, with **Assign** on the same line. That page says
first, in one sentence, how the follow-up compares with the next one on the measure of the rule
that separates them: "Ranks 1 of 3: above MOBL-28 because its incident came back on 101
separate days, against none for MOBL-28.", or "…above ITO-9592 by age only, open 5 years
against 20 months." (`src/shared/rankWords.ts`). Its lozenges use the short form ("3 years
late", "came back on 101 days"), the target bar says its value ("Week 157 of a 4-week target"),
and "Open the work that hit it" and "Open the plans that changed" are offered only when there
is something to open. The first tab, **Ranked**, lists
every unfinished follow-up; each row has one action, its follow-up's key and title, which opens
why it ranks, where **Assign** sits beside the buttons at the top. **Assign** is a person picker that assigns the follow-up in Jira as the viewer, so
Jira's own rule on who may assign applies, and a refusal says why. A number at zero is not
drawn as a tile, and is said once in a sentence instead. The ranked table has the same
columns on every board, a site's own or a sample's; a count at zero, or a follow-up with no
owner, leaves its cell empty, and **Owner**, **Work waiting** and **Plans changed** are left out
when every row is empty there (`rankedColumns`, `src/shared/tableWords.ts`). A count at zero is left out of every facts line, on the board, the
gadget and the panel: never "Hit 0 times" or "0 waiting". A hit count always carries its
window, on the board, the gadget, the panel and in agent text: "Hit 9 times in 30 days". One number left alone is a sentence too: "7 unfinished follow-ups; the
oldest 2 years." Where a follow-up's label disagrees with its rank, it says so in one line:
"Ranks 1 of 7, though labelled Low." When the first ties with others on hits and ranks first by
age, the reason says the tie: "Tied with 2 others on hits (10 in 30 days); it ranks first
because it is the oldest, open 2 years." What it costs people leads; what shipping changes for
agents follows, short: "Once it ships, agents may change its 7 files without a sign-off."
On this site's own board, a small **Since install** row counts what changed since Sore Spot
was installed, from its own records only: follow-ups shipped, the median days from incident
to production for those, sore spots healed by them, and work items told to go ahead. A zero
is left out, and when nothing shipped it says so in one line. The sample board leaves it out,
since a sample's past is moved to today.
The board opens on **Ranked**; "What hurts most" is the dashboard gadget's title. While sore
spots wait for their owner's review, Ranked says how many ("4 sore spots wait for their owner's
review. Until then they warn nobody.") with one button, **Review 4 new sore spots**, that opens
them; a review, while it waits or just after it is approved, leads **Back to the sore spots to
review**. Each is still reviewed one at a time, by its own incident's owner. On a site's own records where nothing has been hit yet, the board names the next step
from the same records as Start here's first week (`src/shared/nothingHit.ts`): files waiting
for the viewer first ("Approve files for 7 incidents"); else, with no code host paired, **Pair
GitHub or Bitbucket**, which opens Settings at pairing; once paired, "Run backfill once on
GitHub (Actions → Sore Spot backfill)"; once that ran, only where hits come from. It never
asks for a step Start here marks done.
Hits from history (backfill's past commits, below) count like any other hit within the 30
days; where they make up part of a count, the follow-up's "why it ranks" and **Ship this next** say
so ("Includes 36 past changes read from git history by backfill."), and the rows behind the
number show each as "A past commit, from git history".

On a site's own records, "its incident came back" counts resolved incidents whose titles read
the same once ticket numbers, ids and tool tags are taken out (`src/core/recurrence.ts`).
A title match is not proof of a new failure: an alert that opens a ticket each time it fires
files dozens on one bad day. So title matches are counted in episodes: incidents within 24
hours of an episode's first one are that one episode, and the windows do not chain (an alert
every 12 hours for ten days is ten days, not one). Every surface says both numbers: "came back
on 4 separate days (161 alerts with the same title)", and the ranking uses the separate days.
When more than 20 incidents of one title fall within any 30 days (about one every working
day, which is what an alert opening a ticket each time it fires looks like, and more than
people file and review by hand), the doubt stays beside the count even then: "(161 alerts with
the same title; may be one alert repeating)", and that count never leads **Ship this next** on
its own: the reason line falls back to the next measure of the rule on which the first
follow-up beats the second, and adds the repeat count after it with the doubt beside it. On the
Ranked tab, **Which incidents** under the count lists the incidents behind it, newest first,
with their keys and dates: only those the viewer may open in Jira, asked of Jira as the viewer;
the rest are counted and not named. A reading taken before episodes were counted keeps its old
words ("came back 161 times (matched by title)") until the site is read again.

Two follow-ups whose incidents share a title (matched the same way) are both listed, and the
lower one says **Same incident title as MOBL-37** under its incidents, so two rows of "Billing
system is sending duplicate bills" read as one kind. Wherever only age put a row above the
next one (every count of the rule equal), its Open cell says so: **Above WMR-11 by age only**.

Linked work that is the post-incident review itself (a title that starts "Post Incident Review",
"Post-mortem" or "PIR", or a work type of that name) is not a follow-up: it is listed apart with
linked incidents and alerts, under More, and never ranked. A follow-up that only mentions a
review is kept. There is no setting to rank reviews (`src/backend/services/linkedNoise.ts`).

An age reads the same on every surface, screens and agent text alike: in days under 60, then
in months, then in whole years ("40 days", "11 months", "2 years").

Screens keep the six words above, each defined where it first appears: a state's mark says
what the state means on hover ("Healed: the follow-up is deployed to production, so this sore
spot stopped warning."), the "Still open", "Stopgap" and "Times hit" labels say what a
follow-up, a stopgap and a hit are on hover, and the Ranked, Sore spots and Healed tabs each
open with one line that defines their word. Start here says what a sore spot is under **Your
site**, so the board needs no glossary. Start here has three parts:
**Your site** (what the reading of the site found, and its one action), the sample world, and,
folded, **Make your own incident** and **More** (how it works, the six words, asking an
agent, the Fernhill sample and what is off on this site). Where the reading of the site found
unfinished follow-ups, its counts say what they count ("4 incidents with an unfinished
follow-up"; the board's "3 unfinished follow-ups, from 4 incidents", since incidents may share a
follow-up; the tab "Sore spots (4 to review)"), and its one primary button is **Review 12 new
sore spots**, which
opens the board's list to review, and the sample world is folded under it ("Or try it on
Wikimedia's public record") with no primary button of its own.

Under **Your site**, once the reading found something, **Your first week** lists five steps,
each ticked from the site's own records, never from clicks, and each with one button or link:
"Scan your incidents (done: 12 found)", "Pair GitHub or Bitbucket", "Run backfill once" (done
once past commits proposed a file or counted as a hit), "Approve each fix's files (7 waiting)"
(done once nothing waits and a person approved some), and "Turn on coding-agent tools" (done
once an agent checked a change or reported files here). It goes once every step is done
(`src/shared/firstWeek.ts`).

A sample world is stored with its dates moved to today, so ages and 30-day counts read as on
its story's day. A screen never shows a moved date: a date from the story is shown as the day
it was (11 February 2019), and something done since the load, such as a deployment recorded
by hand, as the day it happened. A receipt whose incident is from the story and whose healing
happened live says the days only ("Open for 367 days"). A sample loaded before Sore Spot kept
the size of that move works it out again from the stored date of its earliest incident and
the time it finished loading.

On a work item's panel, one button checks the files its work changes: **Check the files this
work changes** opens a field in place (or, on a follow-up or an incident, the Check page).
Each state of the panel has one primary button: open the sore spot on an incident, record a
production deployment on a follow-up, record an answer, confirm the answers, or, when nothing
else asks, check the files. Each card on the panel opens by saying what its facts are about,
before any of them: the incident's title in full, then the key and the follow-ups on a small line that wraps
between them ("Varnish redirected every upload and maps request" / "WMR-1 · follow-up WMR-6").
The panel is titled Sore Spot, so a card does not say the name again.
On the review page, work items the Teamwork Graph links nothing to are named in one line ("The
fix and 2 follow-ups have nothing linked in the graph yet: …"), and a healed or retired sore
spot leaves out the optional fields nobody filled in. In a sore spot's history, the line
beside a state's lozenge says what the change meant ("✓ Healed Every follow-up is in
production: changes are no longer warned"), never the state's word again.

## What a person sees, and what an agent is told

"Check a change" shows one check twice: the card a person sees, and word for word the text
a coding agent receives for the same files. They are built from the same result, so they
cannot drift apart.

An agent can read a card and answer it. After a severe incident its answer stays
**unconfirmed** until a named person stands behind it. Both limits are set by a Jira admin
under Settings, and both lift by themselves when the sore spot heals.

On a site's own records, that person is someone other than the one the agent works for. The
confirmation is refused where it is recorded, not only hidden on screen, and the panel says
"Someone other than <name> must confirm this: the agent works for them." On sample data the
same person may confirm, so one person can try the whole loop alone, and the panel says so.

Nor can that person step around the confirmation by giving the answer themselves. At the
severities where an agent's answer needs another person, a person's own answer waits for
someone else's confirmation too, on a site's own records, on a work item where their own agent
answered, and on any work item for a sore spot their agent answered in the last 30 days, so
answering under another work item does not help: "Someone other than <name> must confirm
this: their agent also answered on this work item, or on this sore spot in the last 30 days."
Anywhere else a person's own answer stands at once; on sample data it always does.

An answer is given for what its card showed, not for the whole work item. The card says what
it matched; the answer sends that back and only that is kept with it. Sore Spot refuses the
answer if the card named code no check of the change matched, or if the pull request's files
now reach code the card did not show ("Look at the card again"). On the next check the answer
stands only while every sore file the pull request touches was among what it was given for:
a push that reaches another sore file is asked again ("The change now touches more of this
code than when it was answered"). An answer given, or an agent's answer confirmed, while a
pull request's check waits is kept for that pull request; an answer given with no pull request
waiting stands only for checks of no pull request (the panel, an agent's preview), and is
never bound to one checked later. The newest answer of the work item speaks for every check,
ordered by when it was given: given for another pull request, that one is asked again ("This
is a different pull request from the one answered"); given for none, "The newest answer was
given while no pull request waited: answer it for this pull request." A check from an older
Action that names no pull request is not asked again.

An answer is also bound to the code it was given for. An answer and its confirmation keep the
pull request's head commit. On a pull request an agent made, or one whose maker cannot be
told, and for any answer that came from an agent or needed a person's confirmation, the answer
stands only at the head commit a person stood behind: the one a confirmation
was given at, or the one a person's own answer was given at. A new commit after it, or a head
nobody confirmed, asks again: "New commits since this answer was confirmed: a person confirms
again." On the panel the answer then offers **Confirm again at the current head**, which
records a new confirmation at that head, under the same rights as the first. On a person's
pull request a person's own answer is not asked again for a new commit; only a push that
reaches another sore file is. "Hands off" on a pull request whose maker cannot be told holds:
no answer clears it there.
A screen shows the head commit each waiting pull request is at, short ("acme/app#12 is at
commit 3f9c2a1."), and sends back an opaque token of each head it showed; when a pull request
has moved on since, the answer or confirmation is refused ("New commits arrived since you
opened this; look again.") and nothing is recorded. The screen chooses among waiting pull
requests by a token too, which only the server reads. A restricted card names no pull request:
its choices are "Pull request 1", "Pull request 2", it shows no heads, and a viewer shown only
restricted cards is sent neither names nor heads. Refusals of a choice name no pull request.

Every pull request of the work item whose check waits is kept, each for up to a month; one
leaves when its check passes whole. A pull request sent in several batches leaves when the
final batch of a head commit passes and every batch of that head passed; otherwise it stays
until its month is out. When several wait, the panel names them
and asks which one the answer, or the confirmation, is for; Sore Spot takes only one of them,
and refuses an answer that names none ("Several pull requests wait on this work item"). When
it cannot read which pull requests wait, it records nothing and says "Could not read which
pull request waits; try again"; when it cannot note that one waits, the check fails rather
than leave an answer unbound. The pull request check judges this by its own file list;
the work item's panel, which names no file, shows what every check of the work item matched.
Whoever confirms an answer sees one line, such as
"Covers: modules/varnish/manifests/instance.pp".

A pull request a coding agent made is checked as an agent's change. The GitHub Action counts
it so when the pull request has the label `agent`; when a known coding agent's account opened
it (Copilot, Devin, Claude, Codex, Cursor, OpenHands, Jules or Sweep); or when any of its
commits has such an account, or an agent's signing name or address, as author or committer,
or a `Co-authored-by:` trailer naming a known coding agent. Then "hands off" holds at the
merge: only a person's change may merge there. It fails closed: when GitHub will not list
the commits, the pull request has more than the 250 it lists, or a bot Sore Spot does not
know opened it, the change is held as an agent's wherever the level is hands off.
Dependabot, Renovate and GitHub Actions are known automation, not agents. Adding or taking
off the label checks again. An agent that commits without a trailer, a label or an agent
account is treated as a person: one that works under a person's own account and leaves no
trace in its commits counts as a person's change.

The Bitbucket app applies the same rules, from the Action's own list in
`github/src/agentNames.mjs`: the pull request's author or any commit's author is a known agent
account, a commit is signed with an agent's name or address, or a `Co-authored-by:` trailer
names one. When the commits cannot all be read, or an app or team account Sore Spot does not
know opened or committed to the pull request, the change is held as an agent's at hands off.
Bitbucket has no `agent` label.

A person confirms once per work item, not once per answer. Where an agent answered several
sore spots on one work item (a comment-only change that touches two of them), the panel says
**To confirm** and offers one button, **Confirm 2 answers**, under the same rules; each answer
is still recorded as confirmed by that person, and any answer they may not confirm is left
for someone else.

An agent's reply is plain text. Its first line is the result: "Result: go ahead.", "answer
needed", "waiting for a person to confirm", "waiting", "this is the follow-up", "hands off"
or "nothing recorded here". Each answer then says its status outright: "Confirmed by
<name>, <date>", or "Not confirmed yet." Where a person confirms is said once, not per card:
"A person confirms the answers on <key> in Jira, all at once, before this change merges." On
sample data it names the world the records belong to,
Wikimedia's replayed record or Fernhill Tickets.

`list-pressure` and `list-waiting` take an optional `records` input, `site` or `sample`.
Left out, they read the site's own records, or the sample when the site has none yet. Every
reply starts by naming whose records it read: "From this site's own records." or "From the
loaded sample: Wikimedia's public record, replayed, not this site's own records." So Rovo
never labels a site's follow-ups as the sample's.

Once a person confirms an agent's answer, the work item's panel says "Confirmed by <name>,
<date>." A pull request comment says only "(confirmed by a person in Jira, <day>, <HH:MM>
UTC)": it never names the person, because a pull request may be public.

## When the follow-up ships

Until it ships, a follow-up done in Jira opens its panel with "Done, not deployed": "Done in
Jira, not yet deployed to production. The warnings stay until it is." Before that its lozenge
says "Not deployed". Once it counts, "Shipped": "Deployed to production. Its sore spot
healed.", or "Another follow-up of this incident is still open." when one is. Sore spots of
other incidents still on its files are listed after that, under **Still open on these files,
from other incidents**, with a grey mark instead of a red "Open", so "healed" is never read
beside a red card.

The panel's collapsed header carries one lozenge, so a sore spot is noticed before anyone opens
it (the issue context's `dynamicProperties`; Forge's `jira:issueGlance` is deprecated in favour
of this module). It leads with what the open panel leads with: this work item's own state. In
order: "Waiting on WMR-6" (or "Waiting on a follow-up" where the sore spot is limited: the
lozenge is read as the app); a follow-up's "Shipped", "Done, not deployed" or "Not deployed"; an
incident's "To review", "Sore spot" or "Healed"; then, on work that only touched sore spots,
"Answer needed", "To confirm", "Answered", or "Sore spot" ("2 sore spots"). Sore spots
other incidents left on the same files never outrank this work item's own state, except when
they ask something of the reader: after "Shipped", "Healed" or "To review", an answer or a
confirmation still needed on the same files shows as "Answer needed" or "To confirm"; a count
of other open sore spots is left to the open panel. Nothing shows when none applies. About
twelve characters at most, because Jira reserves the lozenge's width and squeezes the title
and the one-word label beside it: "Code" (Forge requires a label, and Jira draws the lozenge over the end of a longer one). The
status is chosen by a pure function (`src/shared/panelStatus.ts`) from Sore Spot's own rows; Jira asks
for it on the first render and each time the panel is collapsed. Done alone
counts only when the incident's owner said at review that the follow-up has no code to
deploy, such as a runbook; the panel says so. Commits that do not name its key never make it
"no code".

The follow-up's panel says what shipping it changed: which sore spots healed, which work
was told to go ahead, and which stopgaps may now go. A stopgap is listed as safe to remove,
on the panel and above the board's history, with one button that opens the cleanup task
beside the follow-up. That is a named decision, made once. The task is deliberately not
linked to the incident: an open work item linked to an incident would be proposed as one of
its follow-ups, and reopen what just healed.

An agent is told the same. For 180 days after a healing, the window in which the daily sweep
still evaluates it again, a check of its files says "Result: nothing open here." and then
the healing: which incident, on what day, which follow-up counted and the record it rests on
("recorded by hand by" a named person, a pipeline, a change record), the stopgap that may now
go, and the cleanup task if one was opened. It asks nothing and still says that it does not
mean the code is safe. A rollback on record takes the line away at once, and a later incident
on the same files replaces it with its own card. A viewer who may not open the incident is
told only that a sore spot there healed, and whom to ask. On any card a person sees, a
follow-up they may not open in Jira is not named, nor its title or owner: the card says "And 1
follow-up you cannot open." (asked of Jira as the viewer, like the pressure board; a failed
search names none).

## Did the fix hold?

Every open follow-up carries a target. Atlassian's incident handbook gives priority actions
an SLO of four or eight weeks: four after a severe incident, eight otherwise. The board
shows "Week 3 of 4" beside each one, or "5 months past its 4-week target" once late, and a Jira admin can change both numbers under Settings.

When a sore spot heals, its review shows **what it cost while open**: how long it was open
against the target, how many times work hit it while it was open, how many plans changed, and how
much waiting work was told to go ahead. Every line is a count from the records.

Then Sore Spot keeps watching. If a later incident hurts the same code, the earlier sore
spot is marked **did not hold**: on its review, on the Repeats tab, and on the new card,
which tells a person and an agent alike that the last fix did not hold here. A fix that goes
30 days with no new incident on its code counts as **held**. The board charts the sore spots
not yet healed, week by week for the last year, and counts how many fixes held. All of it is read from
incident dates and healings, so a site sees its own history on the day it installs. Nothing
is estimated. The line under the chart counts as the Healed tab does: a sore spot found already
closed is "closed before Sore Spot was installed", never healed, and the dates carry the year
whenever the chart crosses one or is not this year.

The sample world includes one re-injury: the search index rebuild healed in April and was
hurt again in September.

## Which files did the fix change?

Jira cannot see it. The incident's owner names the files at review, or a coding agent that
has the repository reports them with `report-fix-files`. Reported files arrive as proposed
files: they warn nobody until the owner approves them. The owner is told on the incident in
one comment, the board flags the sore spot, and the review lists who reported each file.
Reporting needs the right to comment on the incident, and only plain paths are accepted.

Where the Bitbucket companion is paired, the files also arrive by themselves. When a pull
request is merged and its title or branch names the incident, or the work item that is its
fix, its changed files are proposed the same way, renamed files under their new path. A
follow-up is the cure, not the fix, so naming one proposes nothing, and a healed sore spot
takes nothing. The review says "From pull request #12 in acme/payments", and the owner
approves them like any reported file, or at once with "Approve all from pull request #12",
under their own name. The files the whole repository shares (lock files, lint and CI
settings, `CONTRIBUTORS` and the like; see backfill below) are never proposed. A
pull request of more than 50 files proposes nothing; the comment says to name them at review.

Reviewing them one sore spot at a time left a new site's board silent for weeks, so every
proposed file waiting for a person is also gathered on one page, **Files waiting for you to
approve** (`/proposals`, `src/core/proposals.ts`). Start here, and the board while nothing has
been hit or reviewed, offer it as one action: "Approve files for 7 incidents". Each
proposal is one incident: its key and date, its unfinished follow-ups (an incident or an alert
linked as work is not one), each file with where it came from ("From the merged pull request
#12 in acme/payments", "From past commits naming T216140 in operations/puppet", "Reported by a
coding agent, for Inès Duarte"), and the card's words, approved or drafted, or none yet. The
person approves one incident's files, or all of them at once, under their own name. The rights
do not change: only incidents the person may edit in Jira are listed (asked of Jira as them,
at most 50 in one look), and each is asked again when they approve. Only the files they saw that
still wait are approved: a file turned down since stays out, and a file that arrived since is
not approved unseen. Lock files and other files the whole repository shares, the site's silent
files, and healed or retired sore spots are left out. Turning one file down is still done in
the incident's review.

Where Jira Service Management mirrors Bitbucket Pipelines deployments as "[System] Change"
work items, linked to the work they deployed through the "Deployments" link type, the
repository each one names is proposed too: `repository: Billing`, a whole repository with no
file, "From Deployment 14 of Billing:master, ITO-181". The owner approves or turns it down.
Approved, a change in that repository gets a planning note, **matched by repository only**:
shown, never counted, like a service. Naming the files is what makes it count.

A repository is one repository however it is spelled: `Wikimedia/operations-puppet`,
`wikimedia/operations-puppet`, `github.com/wikimedia/operations-puppet.git` and a bare
`operations-puppet` all name it, for a file as for a whole repository. Where approved files
of two owners' repositories of that name sit at the same path, a bare name is ambiguous and
fails closed: it matches all of them, and the check says "Name the repository as owner/name to
narrow this." A proposed or removed entry never makes a name ambiguous. Another owner's
repository of the same name (a fork) is another repository when named in full; the action's
`repository` input names the upstream.

## Beyond the loop

Three of these are marked _(Extras)_: they are off until a Jira admin switches on Extras
under Settings, so a new site sees only the loop. A decision already recorded stays visible
either way.

- **Accepted and retired** _(Extras)_. A follow-up closed without being done can have its risk accepted
  until a review date, by a named person with a reason; on that date the sore spot opens
  again. A sore spot whose code is gone is retired, silent for good, kept in the history.
- **Repeats.** A new incident on an earlier sore spot's footprint is listed with the earlier
  answers, on the board's Repeats tab.
- **Needs a look.** Files and services every recent change answered "not affected" (noisy), files no
  check has met for 90 days, and, for a Jira admin, changes in Jira that keep failing, each
  with Jira's refusal in plain words ("The work item is gone, or Sore Spot cannot see it."),
  never its JSON, and the real number of tries ("Tried 3 times, then stopped"). When Jira
  refuses the weekly digest because the site has outgoing email off, the email is given up at
  once, digest emails stop for six days, and the list says so once ("Weekly digest not sent")
  instead of a row for each (`src/shared/jiraErrorWords.ts`).
- **Healed tab.** Done in Jira is not healed, so a sore spot whose follow-ups were done before
  Sore Spot was installed is listed apart, under "Closed before Sore Spot was installed", and
  one that ended on Done with no code to deploy says "Done, no code to deploy". Neither
  is held to the target or asked whether it held. The tab counts only the others
  (`endedHow`, `src/shared/historyWords.ts`).
- **Handing a follow-up to an agent.** From the follow-up's panel: assigned, with a brief
  as a comment (the same brief the `get-cure-brief` tool returns). An agent assigned sore work is told once what it must not undo.
- **The proof** _(Extras)_. The test that shows a fix works keeps a quiet note after healing.
- **Renamed files** _(Extras)_. A merged pull request reports a rename; the owner confirms; the new
  path matches as well as the old one, never instead. Outside agents have no rename tool.
- **Evidence.** Jira's deployment search (its clauses may each be met by a different
  deployment, so a hit is only a candidate: it heals when the work item's records cannot
  mean anything but a production success, such as staging successful beside production
  failed), the Teamwork Graph read as a person (only a deployment it gives a date for: an
  undated one would be stored as now and heal a reopened follow-up; an undated production
  rollback beside a dated success gives no verdict, and beside a dated rollback the rollback
  stands), a paired
  pipeline's report, the test pipeline (recording by hand: on sample data and Start-here
  incidents, and on a site's own follow-ups only if a Jira admin turns it on), a change
  record, and, as the last resort, an owner's confirmation: where no record can be written or
  read, or where the search sees a production deployment and a success it cannot tell apart.
  Then the panel says why the follow-up still waits, a rollback on record is named, and no
  confirmation is offered when every deployment is to production and one was rolled back. The
  pulse watches a confirmation like any search result: a rollback found later reopens it. A
  follow-up of several incidents counts for each of them, so its confirmation, or a deployment
  recorded by hand, needs the right to edit every one of those incidents. A
  healing always says which of these it rests on. A follow-up moved out of Done keeps the
  time: a deployment before it no longer counts, so done again, it waits for a new one. Jira's
  deployment search says only that a deployment exists, not when, so it is not asked for a
  reopened follow-up; a change record counts only if it finished after the reopening. A
  deployment more than 7 days before the follow-up was marked Done (such as a first pull
  request naming its key) does not heal on its own: the panel says "Its last production
  deployment was N days before it was marked Done; its owner confirms the fix is live", and
  offers the owner's confirmation. Jira's search is not asked again for such a follow-up, since
  it would find that old deployment; a pipeline's new report heals it as usual. The week
  leaves room for closing the ticket after the release (`DEPLOYED_BEFORE_DONE_DAYS`).
- **How a search hit is dated.** Forge cannot read, as the app, when a deployment Jira's search
  finds happened: the search has no date clause, and the Teamwork Graph, which has one, is read
  only as a person. So the pulse asks the search about every follow-up of a waiting sore spot,
  open or done, and keeps the first time it found no production deployment of any kind (a
  failed or mixed history does not count as none). A deployment found after that look
  came since, and is dated by the pulse that found it (to within its five minutes); one found
  while the work item is still open is dated then, so a Done more than 7 days later waits for
  its owner as above. A deployment already on record at the first look (Sore Spot installed,
  the follow-up linked, or the pipeline connected after it shipped) cannot be dated: it heals
  nothing on its own, whatever the dates, and the panel says "Jira has a production deployment
  of WMR-6 that Sore Spot cannot date ..." and offers the owner's confirmation, the same path
  as a deployment long before Done. A pipeline's own report (the GitHub Action) is dated when
  Sore Spot receives it, since the Action reports from the deploy job and sends no deployment
  time, and heals as usual. So a first scaffolding pull request naming WMR-6, deployed in
  June, does not heal WMR-6 when it is marked Done in December. An open follow-up with a
  rollback on record is not asked again: a new pipeline report or the owner's word moves it on.
- **Only an approved follow-up heals.** Evidence is kept per work item, and one work item may
  follow up several sore spots. On a sore spot its owner has reviewed, a follow-up the marking
  rule linked later, and nobody approved yet, keeps the sore spot open and never counts
  towards healing it; done and deployed, it does not reopen a healing either. Before the
  review every role is proposed, and the sore spot can only stay "to review", or arrive healed
  from the site scan.
- **A sore spot spanning several repositories heals only when its owner confirms the fix is
  live.** Where the approved files of the sore spots a follow-up is an approved follow-up of
  name more than one repository, no deployment record heals it (a pipeline report, Jira's
  search, the Teamwork Graph, a change record), from one repository or from all: "Its sore
  spot spans several repositories, and a deployment record speaks for one: its owner confirms
  the fix is live." The owner's confirmation is offered; a rollback from any repository still
  reopens it, and the pulse does not search Jira for it.
- **Change records** (E5). A done follow-up linked through "Deployments" to a finished
  change whose environment is Production counts as deployed when its resolution or status is
  a completed one (Done, Completed, Complete, Implemented, Fixed), an app account made it,
  no person has changed its summary, description or links since (its history is read; one
  that cannot be read leaves it unclear), and it names the sore spot's repository by owner and
  name (a name with no owner, or another repository, is unclear). A declined, cancelled,
  rejected, failed, won't-do or duplicate change never counts; an unknown resolution is
  unclear. Jira's API gives the creator's account type, not which integration made it, so any
  app account passes. It counts only if it finished after any reopening and no more than 7
  days before Done: "Deployed to Production by
  change ITO-181 (Deployment 14 of acme/billing:master)". One that names a repository without
  its owner, as Bitbucket Pipelines' mirrored changes may ("Billing:master"), is unclear, and
  the owner confirms instead. A change to Test or Staging does not,
  and the panel says so: "Deployed to Test by ITO-179; not yet to Production". Done in Jira
  is not healed. A change record is dated by its resolution date, never by when Sore Spot read
  it, so the 7-day rule applies: a scaffolding change that reached production 200 days before
  the follow-up was marked Done heals nothing on its own. A change to production with no
  resolution date is "unclear": it heals nothing on its own, the panel says Jira gives no date
  for it, and the owner's confirmation is offered. A pipeline's or the graph's record is never
  overwritten by one, and where a change record that is not unclear was read, the owner's
  confirmation is not offered.
- **Once approved,** changing which work counts as a follow-up, or removing a file or service, needs a
  reason that is kept with a name. Waiting work that is done, closed or deleted leaves the
  list by itself, and waiting work older than 30 days is flagged stale. Two answers given on
  one work item at once leave it on the list only if the later one waits.

Start here lists, under More, what is switched off on the site, and what Sore Spot does instead.

## The pull request check

A second Forge app, in `bitbucket/`, checks each pull request with the same check as every
other surface. It reads the pull request's changed paths and renames from Bitbucket, finds
the Jira work item in the title or branch, and asks Sore Spot through one address:

- **Four results:** clear and a note pass; "answer needed" and "waiting" hold the merge;
  "this is the cure" passes and says so. Naming the follow-up's key passes over nothing: at a
  level that asks for an answer, the follow-up's own card asks too, with one quick answer, "The
  follow-up's fix" (offered only on the sore spot's own approved follow-up), and at "confirm"
  a person confirms it like any other. Only at a level that asks nothing does the cure pass
  unanswered. The cure covers only the sore spots the work item is an approved follow-up of:
  any other sore spot the change touches is judged as on any change, and its card stays
  answerable. A person answers on the pull request's Sore Spot card, as
  themselves, and the check reads the new result.
- **One trust rule:** the address accepts eight kinds of request only: a ping, a check, an
  answer, the files of a merged pull request, past commits' keys and then their files, past
  commits that changed known fixes' files, and a pipeline's deployment. Each is signed with HMAC-SHA256 over a timestamp and the body, and refused if
  older than five minutes, or seen before.
- **One secret per pairing.** A Jira admin pairs a named scope under Settings: one GitHub
  repository, or one Bitbucket workspace. The legacy site-wide shared secret still works
  until an admin removes it. Its secret is shown once, kept encrypted, and good
  for that scope only: a request it signs is refused when it names another repository, comes
  from the other code host, or is a kind that code host never sends (GitHub never answers,
  Bitbucket never reports deployments), and it acts only on sore spots whose approved files
  name its repository, or none. A deployment it reports heals only a sore spot that names its
  repository, unless a Jira admin lets it heal those that name none (Settings, off by
  default). A file that names its repository by name alone, such as `puppet`, says nothing of
  the owner, so it matches only a pairing for one GitHub repository of that name, never a
  Bitbucket workspace or the site-wide secret, which speak for many. Each pairing is renewed
  or removed alone. A GitHub pairing also holds a **deployment secret** (Settings, "Make a
  deployment secret", shown once): a pairing made now needs one to report deployments, unless
  the admin allowed the check's secret, and one made before may add one. It is meant to be
  kept only as an environment secret of the protected `production` environment: the check's secret is on every pull request's run, so
  any branch could sign a deployment with it. Once a pairing has a deployment secret, a
  deployment signed with the check's secret is refused, and the deployment secret signs
  deployments only; the bridge tries both and keeps the one that signed. The old shared
  secret cannot report a deployment for that repository either, and a deployment secret that
  cannot be read refuses deployments rather than falling back to the check's. A GitHub pairing
  made now refuses a deployment signed with the check's secret even before a deployment secret
  is made ("reports deployments only with a deployment secret of its own"), and the shared
  secret cannot report one past it, unless the admin ticked "Allow the check's secret to report
  deployments (not recommended)" when pairing. A pairing made before that rule still reports
  deployments with its one secret, and Settings warns on it: "Any branch's workflow can report
  a deployment for this repository. Make a deployment secret." Two admins changing
  pairings at once each keep their change (a short lock,
  freed by its holder only well inside its 30 seconds, so it never frees another change's). The site-wide secret paired before scopes existed keeps working for
  every code host until an admin removes it; Settings shows it as "Shared secret (all code
  hosts)". Every repository that holds it could write anything, so it is held to less than a
  pairing: it names no person (its checks are made for nobody, and an answer sent with it is
  refused and given in Jira), each request is bound to the repository it names, and a
  deployment it reports heals a sore spot that names no repository only where an admin allowed
  it. Pair each repository on its own instead.
- **Nobody is taken on a code host's word.** An account id from a Bitbucket workspace's own
  pairing is kept only when
  Jira confirms an active person, and dropped when Jira cannot be asked. An answer is recorded
  only for a person Jira says can see the work item; otherwise it is refused, and the check
  says to answer in Jira. It is that person's own answer: a confirmation of an agent's answer
  is given only on a Jira screen. A GitHub pairing never names a person.
- **No viewer crosses the bridge,** so every limited sore spot takes its restricted form.
  An answer still counts on a restricted card: the merge check reads its kind and whether a
  person confirmed it; only its words, and what it waits for, stay out of the reply.
- **A public repository hears only whom to ask.** By default every card on a pull request
  gives the incident's key and whom to ask, never the story. A pairing for one GitHub
  repository has "This repository is public", on by default and for pairings made before it
  existed; a Jira admin turns it off for a private repository, and then shared sore spots'
  cards are sent in full, to that repository only. A Bitbucket workspace and the site-wide
  secret cover many repositories, so they always send the short form. A public repository's
  comment names the work item by its key, without a link to the Jira site. A card that would be
  shown in full elsewhere also says the files that matched (already public in that repository)
  and each unfinished follow-up's key and status, in one line: "Follow-ups not yet in production:
  WMR-14, WMR-11, WMR-15 (done in Jira)." A follow-up with a security level is never named
  there, nor on any card no person reads (a private repository's comment, an agent with no
  viewer), nor is a fix with one; a person is named only the fix they may open. It is only
  counted ("1 more follow-up is not named here"); if Jira cannot be read, none is
  named. No title, story or name crosses; a limited incident's card says only whom to ask, and
  why: "a restricted incident (only some people may open it in Jira)". Answers use the panel's
  labels, "The follow-up's fix" included (`publicCardLines`, `src/shared/cardWords.ts`).
- **It fails open only when it could not connect to Sore Spot at all, and says so.** The
  Bitbucket merge check passes unchecked, and says so, only when no connection was made: an
  unknown host, a refused connection, an unreachable host or network, or a connect timeout.
  If Sore Spot was reached but is too slow (15 seconds), answers with a 5xx, or the connection
  drops after it was made (a reset, a broken pipe, any other socket error), the merge is held.
  A ping only chooses the words: answered, "Sore Spot is up but did not finish checking this
  pull request in time"; not answered, "Sore Spot was reached but is failing". It also holds the merge when Sore Spot refuses the check (any
  4xx, including a pairing it no longer accepts, which says "Pair again"), when the reply
  cannot be read, when Bitbucket will not give the pull request's files, and on any other
  error. In a pull request checked in batches, a later batch that cannot reach Sore Spot never
  passes a merge an earlier batch held.
- **It names the pull request and its head commit.** Each check sends the pull request, its
  whole head commit (a 12-character one from Bitbucket's API is resolved first), whether an agent made it, and which batch of how many it is;
  an answer on the card sends the pull request and head commit too.
- **A large pull request is checked whole.** The bridge reads at most 500 paths a check and
  refuses more, so the paths go 500 a request and the replies are put back together: every
  card, and the worst result wins. A pull request with more files than the app reads from
  Bitbucket does not pass, and says why: part of a change never passes for the whole.
- **Renames** in a pull request are reported as proposals for the owner, like any other.
- **A merged pull request** that names an incident, or its fix, sends the files it changed.
  They are proposals too, and an unpaired workspace sends nothing.

The cost, decided on purpose: a public address means the Jira app is not eligible for
"Runs on Atlassian". A check holds a merge only where the repository makes it required.

### On GitHub

A GitHub Action, in `github/`, does the same through a pairing of its own repository, with
no install step: plain JavaScript on Node, no packages. Its README has the whole setup and a
workflow.

- **The check** reads a pull request's files and renames, writes or updates one comment, and
  fails the step while an answer is needed, so a required status check holds the merge. The
  comment gives the result first, then how to answer, then one collapsed block a sore spot
  (its key, date and title on the line; what happened, what to watch for, the follow-ups still
  open as one short list, and the answer inside). It names no person: a pull request may be
  public. Its one leading line is a fixed template: the verdict (passes, held, answer needed,
  or to confirm in Jira), the sore spots and where their answers stand, and the work item,
  linked to Jira: "Sore Spot: passes · 1 sore spot, answered Not affected · WMR-110", "Sore
  Spot: answer needed · 2 sore spots, not answered · WMR-109", "Sore Spot: held · waits for
  WMR-6 to ship · WMR-27", or, where nothing is asked, "… 1 sore spot, no answer asked". When a card narrows (an incident restricted later, a pairing
  made public), the old comment is deleted, with its edit history, and a new one written, so
  the story does not stay in GitHub's history of edits; otherwise the comment is edited. The
  answer is given in Jira, on the work item's Sore Spot panel,
  which the comment links; re-running the job checks again. With `wait-for-confirmation` (minutes, at most 30),
  a check whose answers wait only for a person's confirmation asks again every 30 seconds and
  passes by itself once a person confirms. A large pull request is checked whole, 500 paths a
  request; one with more files than GitHub lists (3,000) fails, saying why. No account
  crosses: a GitHub user is not an Atlassian account.
- **A merged pull request** sends the files it left in place, as on Bitbucket.
- **Past commits, on day one.** `mode: backfill`, run by hand in a checkout with the whole
  history, reads `git log` (three years by default), groups the files each commit changed by
  the Jira keys its message names, and leaves out files no longer there, vendored code, and
  the files the whole repository shares: lock files, lint, format and CI settings,
  `CONTRIBUTORS`, `LICENSE`, the root `README` and tooling folders such as `rake_modules/`
  (one list, `github/src/fixFileRules.mjs`, which Sore Spot also applies to merged pull
  requests). A key named by more than 50 commits is an umbrella task, not one fix: it proposes
  nothing, and the summary says so ("T349619: 595 commits — an umbrella task, no files
  proposed"). A key proposes at most the 10 files it changed most, and the summary says how
  many were left out. With `extra-key-pattern` it also reads another tracker's ids, such as
  Wikimedia's "Bug: T216140"; Sore Spot matches such an id only in the summary of an
  incident, fix or follow-up it already knows. A key that is an incident, its fix or its
  follow-up proposes its files to that sore spot, for the owner to approve. A preflight sends
  the keys alone first, 2,000 a request, and files go only for the keys Sore Spot knows. The
  log says "N of M keys are known to Sore Spot", counts only. The job summary says first
  "Sent to Sore Spot: N keys, M files", and folds the history's busiest keys away after it;
  which keys were sent is never listed. Run live on the demo fork of
  Wikimedia's `operations/puppet`, it read 60,000 commits since 2019 with 11,829 keys, of
  which 6 were known to Sore Spot, and proposed 19 files to their owners. A dry run prints what would be sent, and asks nothing.
- **Hits from history.** Then backfill counts past hits, so "times hit" is not zero for a
  month after install: the commits of the last `history-days` days (400 by default, at most
  1,000) that changed the known fixes' files, leaving out the fix commits themselves, merges
  and commits changing more than 200 files. Each commit sends only its id, its time, a hash
  of its author keyed with the pairing secret (HMAC-SHA256: a public repository's name is no
  key), and the known files it changed. Sore Spot
  hashes the author again with the site's secret and records one hit per commit on each open
  sore spot of that repository whose approved or proposed files hold the file, marked
  "history", never twice for the same commit. It makes no sore spot and approves nothing.
  Hits before the incident, or after Sore Spot first saw a live hit on that sore spot, are left
  out. The job summary gives counts only ("Counted 36 past changes to the files of 6 known
  fixes since 2025-11-12.").
- **A deployment** from a deploy job (`if: success()`) is written into Jira's deployment
  records under the workflow's name, with the run's link, and kept as evidence E6. The
  ordinary healing rule decides; the follow-up must still be done. Sore Spot takes it only
  for production, only for an approved follow-up, never when the sore spot's approved files
  name another repository, and each run once. A deployment names a work item only through
  the merged pull request of each shipped commit (its title and branch); for a commit with
  no pull request, only the keys its subject starts with count ("KEY-1 …", "[KEY-1] …",
  "KEY-1: …"). A key mentioned later in a message, such as "(see WMR-6)", is not reported. A
  change whose title or subject starts with Revert, Back out, Undo or Roll back, git's "This
  reverts commit" line, or GitHub's `revert-N-` branch is a revert; the newest mention of a
  key decides. A key named only by reverts is reported as rolled back: Sore Spot takes back
  that repository's latest reported deployment of the follow-up, and the sore spot opens
  again. A rollback may name the run it takes back (`rollback-of-run`, optional); either way
  it is taken when that run is this repository's latest report for the follow-up and not yet
  rolled back, whatever Jira's search, another repository or the owner recorded since, and
  refused otherwise; a deployment recorded by hand since keeps the sore spot healed.
  The card and the history say "Reported by GitHub Actions, acme/app workflow Deploy run 42",
  never a person and never "by hand". The test pipeline's setting does not apply.

## Things it never does

- It never says code is safe. No card means only that no recorded incident left a sore spot.
- It never ranks people or teams, and keeps no list of who hit a sore spot. A touch
  stores a one-way hash, salted per site: enough to count distinct people, never to list them.
  A pull request's author who is not an Atlassian account is hashed by their code host login
  when the request names one, else as the person behind that pull request's work item.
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
    sample/    The two sample worlds (Wikimedia's record, replayed; Fernhill Tickets), loader, remover.
    surfaces/  Entry points: resolvers, agent actions, triggers, the job consumer.
  frontend/    UI Kit: app pages, the work item panel, the admin page, shared components.
skills/        The skill an outside coding agent loads.
bitbucket/     The pull request check: its own manifest, the merge check, the card, pairing.
               It shares src/shared/bridge (the protocol and the signature) with the Jira app.
github/        The GitHub Action: the check, a merged fix's files, past commits' files, deployments.
               Plain JavaScript on Node; its tests read its requests with the bridge's parser.
manifest.yml   Every module, function and scope.
```

A few choices worth knowing:

- **Pressure is computed, never stored.** Counts come from ledger rows when someone looks.
  The two Jira fields are copies; the panel is the source.
- **One typed contract.** `shared/api.ts` names every screen call, its payload and its
  result. The resolver and the frontend are both typed from it.
- **Two ways of reading.** For a person on a screen, Sore Spot reads Jira as that person, so
  Jira's own permissions apply. In the background it reads as the app, and shows nothing.
- **Effects can be run again.** Comments, links, deployment records and notifications go
  through a queue of effects, each with a unique key and run under one claim at a time. Effects
  run at least once: a run can write and stop before it is marked done. So a comment carries
  its effect's id as a comment property and is not posted again, a deployment record is
  replaced by its own sequence number, and a notification may, rarely, go twice. An effect
  that fails is tried again from the queue after one minute, then four, then fifteen, and one
  that fails five times is given up and listed for a Jira admin, in plain words; a digest
  email refused because the site has outgoing email off is given up at once and said once. The two number fields are written directly: writing the same number again
  changes nothing. Every unchanged evaluation of a healed sore spot finishes what an earlier
  run left undone.
- **A missed event is caught the next day.** The daily sweep evaluates every living sore
  spot again, and the site's healed ones too: those healed in the last 180 days, and older
  ones whose follow-ups changed since, at most 200 a day. A follow-up reopened without an
  event still reopens its sore spot. It runs under a ten-minute budget per job: past it, the sore
  spots left go on in a new job, and failed writes, the two fields and the panel's flags are
  handed to small jobs of their own. A sore spot that cannot be evaluated is logged and the
  rest go on; the hand-on jobs run whatever failed. The five-minute pulse works 75 seconds of
  its 120, and hands what it found and had no time for, and its watch for rollbacks, to jobs.
- **One runtime, many sites.** Forge may reuse a warm runtime for another installation, so
  what a module keeps between calls (settings, the schema check, the site's secret, a link
  type) is kept per installation. The secret that salts people's hashes is written only if
  absent, so two first uses at once agree on it.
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

To pair: in Jira, Sore Spot, Settings, under "Pair a code host", name a Bitbucket workspace or
a GitHub repository. In Bitbucket, open Workspace settings, Forge apps, Sore Spot for
Bitbucket, and paste the address and secret. In GitHub, keep them as two repository secrets,
and the pairing's deployment secret as a secret of the protected `production` environment;
see [github/README.md](../github/README.md).
Then turn on custom merge checks for the workspace and add "Sore Spot" to a repository's
custom merge checks. `npm run check` at the top covers both apps.

Tests: 2,006 vitest tests in `test/` (`npm test` runs them alone): the plain rules in `core/`,
the shared words and bridge protocol, the GitHub Action, the backend's access checks,
retries, resumable sample load and sweep bounds, with Jira and Forge SQL mocked, and the docs
against [FACTS.md](../FACTS.md). Nothing in them calls a site.

While the companion is a development app, Bitbucket shows its pages only to the app's owner,
who must also be a workspace admin: Bitbucket asks each person to allow the app first, and
only the owner may allow an app in development. The merge check itself runs for everyone.

The app asks for these scopes: `read:jira-work`, `write:jira-work`, `read:jira-user`,
`manage:jira-configuration`, `manage:jira-project`, `storage:app`,
`read:deployment-info:jira`, `write:deployment-info:jira`, `send:notification:jira`, and the
Teamwork Graph's `read:graph:issue:jira`, `read:graph:deployment:external` and
`read:graph:pull-request:external`. `manage:jira-project` and `manage:jira-configuration`
are asked for the sample worlds and "Make your own incident" only: they create a Jira project
and a component, as an admin-level change to the site's configuration, and removing a sample
world moves its project to Jira's trash. No other feature uses them; without them, the sample
worlds cannot be loaded. A new scope, or the
`llm` module, is a major version: deploy with `--approve MAJOR_VERSION_RULE`, then
`forge install --upgrade`. So is the bridge's web trigger.

The companion asks for `read:pullrequest:bitbucket`, `read:repository:bitbucket`,
`read:workspace:bitbucket` and `storage:app`, and may fetch only Forge's web trigger hosts.

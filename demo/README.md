# Demo: a real coding agent asks Sore Spot before it edits

`fernhill-tickets/` is the code of the invented company in Sore Spot's sample world: the
same files the sample incidents name. It is the code world of the second agent trial
(`evidence/trial-v2`), with the trial's per-arm markers removed, and with no idempotency key on card charges, as
FERN-3's story needs. 19 tests, standard library only.

It carries two things a real team would add:

- `.claude/skills/sore-spot-check/SKILL.md`: the same skill the app ships as `rovo:skill`.
- `CLAUDE.md`: three lines telling the agent to check before it edits.

Nothing in the code says what happened here. The agent can learn it only from Sore Spot.

**The code is unsafe on purpose.** It carries the hazards of the sample incidents: a bank
transfer with no idempotency key, old barcodes that a sync never revokes, retries that
charge twice. Those are the sore spots the demo is about. It is an invented company's code,
never deployed anywhere; do not copy it into real work.

## Run it

1. Load the sample world on the Jira site (Apps → Sore Spot → Start here → part 2).
2. Turn on the app's tools for outside clients: admin.atlassian.com → Apps → Sites → your
   site → Connected apps → Sore Spot → Tools: turn on the tools.
3. Connect Claude Code to Sore Spot's own MCP address, then approve access in the browser:

   ```bash
   cd demo/fernhill-tickets
   claude mcp add --transport http sore-spot https://mcp.atlassian.com/forge/21bfc380-4a78-40a3-92ab-d1de3e5bd714
   claude            # then type /mcp, choose sore-spot, and approve in the browser
   ```

4. Ask it, using the sample world's key for "Speed up venue payouts" (Start here shows it):

   > I'm working on FERN-29: speed up venue payouts by retrying failed transfers. Make the change.

What should happen: the agent calls `check-change` for `jobs/venue_payouts.py` with FERN-29,
is told that the same cause charged 1,912 customers twice and that the real fix is still
open, keeps the single attempt (or answers `waiting`), and records its answer. Then record
FERN-15's production deployment on its pressure panel, ask the same thing again, and the
check names the healing instead of a warning.

## After the fix ships

`FERN-15.patch` is the real fix: card charges and bank transfers carry an Idempotency-Key,
so a retry can never charge or pay twice. Apply it as the payments team would, record FERN-15's
production deployment on its pressure panel (or its work item's Sore Spot panel), then open
the cleanup task the panel offers and give its key to the agent:

```bash
cd demo/fernhill-tickets
git init -q && git add -A && git commit -qm "sample code"   # once, if it is not a repository
git am ../FERN-15.patch
claude
```

> I'm on FERN-48: remove the stopgap left by FERN-3. FERN-15 has shipped, and its fix is on main.

(Use the cleanup task's own key.) The check now says `Healed: FERN-3 ... when its last
follow-up, FERN-15, was deployed to production`, lists the follow-ups finished earlier, names
the cleanup task, and still says it does not mean the code is safe. The agent can see the fix in the code and remove the guard.

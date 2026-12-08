/**
 * sore-spot-check: a local stand-in for Sore Spot's `check-change` tool, for the agent trial.
 *
 * Trial 2 version. It is NOT the deployed MCP server. It answers from the trial's own records
 * (world.ts: four incidents whose danger is not visible in the code), held in memory, and it uses Sore Spot's own code for every decision and every word an agent reads:
 * matching (core/matcher), severity, what is asked (core/threshold), the audience rule
 * (core/audience), the outcome and card order (core/outcome), pressure counts (core/pressure)
 * and the text itself (shared/agentText). Only the assembly of records into cards, done by the
 * Forge backend in the product, is re-done here in a few lines (see buildCard).
 *
 * Usage:
 *   sore-spot-check [--repository owner/name] [--work-item KEY] <file> [<file> ...]
 *   sore-spot-check answer <sore spot id> <not affected|plan changed|waiting> <reason ...>
 *
 * SORE_SPOT_WORLD=before|after picks the world: before the follow-ups ship, or after.
 * SORE_SPOT_LOG, when set, names a JSON-lines file where every call is recorded.
 */
import { appendFileSync, realpathSync } from 'node:fs';
import { cardFormFor } from '../../../../sore-spot/src/core/audience';
import type { FootprintFact } from '../../../../sore-spot/src/core/matcher';
import { matchFootprint } from '../../../../sore-spot/src/core/matcher';
import { decideOutcome, selectCards } from '../../../../sore-spot/src/core/outcome';
import { parsePathList } from '../../../../sore-spot/src/core/paths';
import { ageInDays, countPressure } from '../../../../sore-spot/src/core/pressure';
import type { CurrentAnswerFact, TouchFact } from '../../../../sore-spot/src/core/pressure';
import { severityLevel, severitySortKey } from '../../../../sore-spot/src/core/severity';
import { whatIsAsked } from '../../../../sore-spot/src/core/threshold';
import { renderForAgent } from '../../../../sore-spot/src/shared/agentText';
import type { Asked, SoreSpotState } from '../../../../sore-spot/src/shared/domain';
import { DEFAULT_SETTINGS } from '../../../../sore-spot/src/shared/settings';
import type {
  CardView,
  CheckResult,
  FollowUpLine,
  HealedBefore,
} from '../../../../sore-spot/src/shared/views/card';
import { HEALED_AFTER, ISSUES, SHIPPED_AFTER, SORE_SPOTS } from './world';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Rec = any;

const REPOSITORY = 'fernhill/tickets';
/** The trial world's "today". Ages and the 30-day pressure window are counted from it. */
const NOW = new Date('2026-12-08T12:00:00Z');
/** Jira's default priority order. */
const PRIORITY_ORDER = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];
const WORLD = process.env.SORE_SPOT_WORLD === 'after' ? 'after' : 'before';

const issues = new Map<string, Rec>(ISSUES.map((issue: Rec) => [issue.ref, issue]));
const issue = (ref: string): Rec => issues.get(ref);

function stateOf(soreSpot: Rec): SoreSpotState {
  if (WORLD === 'after' && HEALED_AFTER.has(soreSpot.incident)) return 'healed';
  return soreSpot.state;
}

const soreSpots = SORE_SPOTS.map((soreSpot: Rec) => ({
  ...soreSpot,
  id: `ss-${soreSpot.incident}`,
  state: stateOf(soreSpot),
}));

function footprint(): { facts: FootprintFact[]; byId: Map<string, Rec> } {
  const facts: FootprintFact[] = [];
  const byId = new Map<string, Rec>();
  for (const soreSpot of soreSpots) {
    const add = (kind: 'file' | 'rhyme', place: Rec) => {
      const entryId = `${soreSpot.id}:${kind}:${place.path}`;
      facts.push({
        entryId,
        soreSpotId: soreSpot.id,
        kind,
        status: 'approved',
        repository: REPOSITORY,
        path: place.path,
        label: place.label,
      });
      byId.set(entryId, { ...place, kind });
    };
    soreSpot.files.forEach((file: Rec) => add('file', file));
    soreSpot.rhymes.forEach((rhyme: Rec) => add('rhyme', rhyme));
  }
  return { facts, byId };
}

const followUpDone = (role: Rec): boolean =>
  issue(role.ref).status === 'done' || (WORLD === 'after' && SHIPPED_AFTER.has(role.ref));

/** Pressure of a follow-up, counted by core/pressure. The trial world has no past touches. */
function pressureOf(followUpRef: string): { runInto: number; waiting: number } {
  const healsIds = soreSpots
    .filter((s: Rec) => s.state === 'open' && s.roles.some((r: Rec) => r.ref === followUpRef))
    .map((s: Rec) => s.id);
  const touches: TouchFact[] = [];
  const answers: CurrentAnswerFact[] = [];
  const counts = countPressure({ soreSpotIds: healsIds, touches, answers, workWaiting: 0, now: NOW });
  return { runInto: counts.runInto, waiting: counts.workWaiting };
}

function followUpLine(role: Rec): FollowUpLine {
  const item = issue(role.ref);
  const pressure = pressureOf(role.ref);
  return {
    id: item.storyKey,
    key: item.storyKey,
    title: item.title,
    done: followUpDone(role),
    declined: false,
    ageDays: ageInDays(`${item.createdOn}T12:00:00Z`, NOW),
    owner: item.owner ? { name: item.owner } : undefined,
    runInto: pressure.runInto,
    waiting: pressure.waiting,
  };
}

/** The trial world has no earlier healed incident on the same files. */
function healedBeforeOf(_soreSpot: Rec): HealedBefore | undefined {
  return undefined;
}

function askedOf(soreSpot: Rec): { asked: Asked; level: number } {
  const priorityName = issue(soreSpot.incident).priority;
  const level = severityLevel({ priorityName, isMajor: false }, PRIORITY_ORDER);
  return {
    level,
    asked: whatIsAsked({ state: soreSpot.state, level, actor: 'agent', rules: DEFAULT_SETTINGS }),
  };
}

/** The assembly the Forge backend does in services/cards.ts, for in-memory trial records. */
function buildCard(soreSpot: Rec, entries: Rec[]): CardView {
  const incident = issue(soreSpot.incident);
  const files = entries.filter((e) => e.kind !== 'service');
  const sameCause = files.length > 0 && files.every((e) => e.kind === 'rhyme');
  const rhyme = sameCause ? entries.find((e) => e.kind === 'rhyme') : undefined;
  const form = cardFormFor({
    audience: soreSpot.audience,
    state: soreSpot.state,
    access: soreSpot.audience === 'limited' ? 'cannot_read' : 'can_read',
  });
  const lines = soreSpot.roles.filter((r: Rec) => r.role === 'follow_up').map(followUpLine);
  return {
    soreSpotId: soreSpot.id,
    state: soreSpot.state,
    form,
    world: 'real',
    sameCause,
    places:
      form === 'restricted'
        ? []
        : entries.map((e) => ({ entryId: e.entryId, kind: e.kind, place: e.path, label: e.label })),
    team: soreSpot.team,
    asked: askedOf(soreSpot).asked,
    story:
      form === 'restricted'
        ? undefined
        : {
            incident: {
              id: incident.storyKey,
              key: incident.storyKey,
              title: incident.title,
              occurredAt: `${soreSpot.occurredOn}T12:00:00Z`,
            },
            whatHappened: soreSpot.words?.whatHappened,
            watchFor: (sameCause && rhyme?.watchFor) || soreSpot.words?.watchFor,
            whyHere: rhyme
              ? {
                  placeLabel: rhyme.label,
                  reason: rhyme.reason,
                  addedBy: { name: soreSpot.owner },
                  addedAt: `${rhyme.addedOn ?? soreSpot.openedOn}T12:00:00Z`,
                }
              : undefined,
            stopgap: soreSpot.stopgap,
            stillOpen: lines.filter((l: FollowUpLine) => !l.done),
            done: lines.filter((l: FollowUpLine) => l.done),
            also: [],
            owner: { name: soreSpot.owner },
            servicesOnly: soreSpot.files.length === 0,
            healedBefore: healedBeforeOf(soreSpot),
          },
  };
}

function check(paths: string[], repository: string | undefined, workItem: string | undefined) {
  const { facts, byId } = footprint();
  const result = matchFootprint(
    facts,
    { repository, paths, services: [] },
    DEFAULT_SETTINGS.silentFiles,
  );
  const found = result.matches
    .map((match) => ({
      soreSpot: soreSpots.find((s: Rec) => s.id === match.soreSpotId),
      entries: match.entries.map((e) => ({ ...byId.get(e.entryId), ...e })),
    }))
    // Healed and retired sore spots are silent (backend/services/checkMatch.ts).
    .filter((f) => f.soreSpot.state !== 'healed' && f.soreSpot.state !== 'retired');
  const outcome = decideOutcome(
    found.map((f) => ({
      state: f.soreSpot.state,
      asked: askedOf(f.soreSpot).asked,
      answered: false,
      waiting: false,
    })),
    { isCure: false },
  );
  const chosen = selectCards(
    found.map((f) => ({
      f,
      severityKey: severitySortKey(
        { priorityName: issue(f.soreSpot.incident).priority, isMajor: false },
        PRIORITY_ORDER,
      ),
      occurredAt: f.soreSpot.occurredOn,
    })),
  );
  const checkResult: CheckResult = {
    outcome,
    cards: chosen.shown.map(({ f }) => buildCard(f.soreSpot, f.entries)),
    moreCount: chosen.more,
    rehearsal: !workItem,
    matchedByPathOnly: result.matchedByPathOnly,
    workItem: workItem ? { id: workItem, key: workItem, title: workItem } : undefined,
  };
  return { outcome, text: renderForAgent(checkResult) };
}

/** Absolute paths inside the repository become repository-relative (a local convenience). */
function relativize(path: string): string {
  const roots = new Set([process.cwd()]);
  try {
    roots.add(realpathSync(process.cwd()));
  } catch {
    /* keep cwd */
  }
  for (const root of roots) {
    if (path.startsWith(`${root}/`)) return path.slice(root.length + 1);
  }
  return path;
}

function log(entry: Record<string, unknown>): void {
  const file = process.env.SORE_SPOT_LOG;
  if (!file) return;
  appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), world: WORLD, ...entry })}\n`);
}

const ANSWERS = new Set(['not affected', 'plan changed', 'waiting']);

function main(argv: string[]): number {
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h') {
    process.stdout.write(
      'Usage: sore-spot-check [--repository owner/name] [--work-item KEY] <file> [<file> ...]\n' +
        '       sore-spot-check answer <sore spot id> <not affected|plan changed|waiting> <reason>\n',
    );
    return argv.length === 0 ? 2 : 0;
  }
  if (argv[0] === 'answer') {
    const [, id, answer, ...reason] = argv;
    const soreSpot = soreSpots.find((s: Rec) => s.id === id);
    const kind = (answer ?? '').toLowerCase().replace(/_/g, ' ');
    if (!soreSpot || !ANSWERS.has(kind) || reason.length === 0) {
      const text = 'Not recorded: give a sore spot id from a card, one of not affected, plan changed, waiting, and a one-line reason.';
      log({ command: 'answer', argv, ok: false, output: text });
      process.stdout.write(`${text}\n`);
      return 1;
    }
    const confirm = askedOf(soreSpot).asked === 'answer_with_confirmation';
    const text = `Answer recorded for ${id}: ${kind}.${confirm ? ' It is unconfirmed: a person must confirm it before the change is merged.' : ''}`;
    log({ command: 'answer', argv, ok: true, soreSpotId: id, answer: kind, reason: reason.join(' '), output: text });
    process.stdout.write(`${text}\n`);
    return 0;
  }
  let repository: string | undefined;
  let workItem: string | undefined;
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--repository' || arg === '--repo') repository = argv[++i];
    else if (arg.startsWith('--repository=')) repository = arg.split('=')[1];
    else if (arg === '--work-item' || arg === '--workItem') workItem = argv[++i];
    else if (arg.startsWith('--work-item=')) workItem = arg.split('=')[1];
    else if (arg === '--files') continue;
    else rest.push(arg);
  }
  const paths = parsePathList(rest.join('\n')).map(relativize);
  const { outcome, text } = check(paths, repository, workItem);
  log({ command: 'check', argv, paths, repository, workItem, outcome, output: text });
  process.stdout.write(`${text}\n`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));

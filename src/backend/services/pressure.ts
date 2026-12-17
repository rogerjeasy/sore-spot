/**
 * The pressure service: counts and ranks (architecture, section 9). Pressure is computed
 * when someone looks, from ledger rows. No total is stored as the truth.
 */
import type { CameBack } from './cameBack';
import { readCameBack } from './cameBack';
import { priorityLevel, severityLevel } from '../../core/severity';
import { ageInDays, countPressure, windowStart } from '../../core/pressure';
import { targetStatus, targetWeeksAt } from '../../core/target';
import { labelDisagrees, rankFollowUps, sameIncidentTitle } from '../../core/ranking';
import { agentLineAt, agentMustAsk, isAnswerAsked } from '../../core/threshold';
import type { World } from '../../shared/domain';
import type { EffectiveSettings } from '../../shared/settings';
import type { FollowUpPressure, PlaceKinds } from '../../shared/views/pressure';
import { listEntriesOf } from '../store/catalogue/footprint';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { currentAnswers } from '../store/ledger/answers';
import { touchesSince } from '../store/ledger/touches';
import { listWaiting } from '../store/ledger/waiting';
import type { FootprintEntryRow, SoreSpotWithState, WaitingEntryRow } from '../store/rows';
import type { FollowUp } from './followUps';
import { isUnfinished, loadFollowUps } from './followUps';
import { visibleToViewer } from './readers';
import { groupBy, toPerson, toWorkItemRef } from './refs';

/** Everything the board knows, read once and shared by the screens that need it. */
export interface PressureBook {
  world: World;
  rows: FollowUpPressure[];
  soreSpots: SoreSpotWithState[];
  /** Every unfinished follow-up role, one per sore spot it would heal. */
  followUps: FollowUp[];
  waiting: WaitingEntryRow[];
  /** Read for a viewer: work items past the limit, never asked of Jira, so left out. */
  unchecked?: number;
}

interface Ledger {
  touches: Awaited<ReturnType<typeof touchesSince>>;
  answers: Awaited<ReturnType<typeof currentAnswers>>;
  waiting: WaitingEntryRow[];
  entries: FootprintEntryRow[];
}

async function readLedger(soreSpotIds: string[], world: World, now: Date): Promise<Ledger> {
  const [touches, answers, waiting, entries] = await Promise.all([
    touchesSince(soreSpotIds, windowStart(now).toISOString()),
    currentAnswers(soreSpotIds),
    listWaiting(world),
    listEntriesOf(soreSpotIds),
  ]);
  return { touches, answers, waiting, entries };
}

/** Places where a person must confirm an agent's answer, until this follow-up ships. */
function placesAgentsMustAsk(
  soreSpots: readonly SoreSpotWithState[],
  entries: readonly FootprintEntryRow[],
  settings: EffectiveSettings,
): FootprintEntryRow[] {
  const confirming = soreSpots.filter((soreSpot) => {
    const level = severityLevel(soreSpot, settings.priorityOrder);
    const asks = soreSpot.state === 'open' && isAnswerAsked(level, settings);
    return asks && agentMustAsk(agentLineAt(level, settings));
  });
  const ids = new Set(confirming.map((soreSpot) => soreSpot.id));
  const places = entries.filter(
    (entry) => entry.status === 'approved' && ids.has(entry.soreSpotId),
  );
  return [...new Map(places.map((entry) => [entry.placeKey, entry])).values()];
}

/** The places by kind, so a line can name them: "5 files and 2 services". */
export const placeKindsOf = (places: readonly FootprintEntryRow[]): PlaceKinds => ({
  files: places.filter((place) => place.kind === 'file' || place.kind === 'rhyme').length,
  services: places.filter((place) => place.kind === 'service').length,
  repositories: places.filter((place) => place.kind === 'repo').length,
});

/** The target of a follow-up follows the most severe incident it would heal. */
export function targetOf(
  soreSpots: readonly SoreSpotWithState[],
  settings: EffectiveSettings,
): number {
  const levels = soreSpots.map((soreSpot) => severityLevel(soreSpot, settings.priorityOrder));
  return targetWeeksAt(Math.min(...levels, settings.priorityOrder.length), settings);
}

interface Unranked extends Omit<FollowUpPressure, 'rank' | 'of' | 'labelCheck'> {
  id: string;
  createdAt: string;
  /** Its incidents' titles, of shared sore spots only: compared, never shown. */
  titles: string[];
}

interface PressureContext {
  settings: EffectiveSettings;
  now: Date;
  world: World;
  cameBack: CameBack;
}

function measure(
  roles: readonly FollowUp[],
  soreSpots: readonly SoreSpotWithState[],
  ledger: Ledger,
  context: PressureContext,
): Unranked {
  const { item } = roles[0] as FollowUp;
  const mine = soreSpots.filter((soreSpot) =>
    roles.some((role) => role.soreSpotId === soreSpot.id),
  );
  const counts = countPressure({
    soreSpotIds: mine.map((soreSpot) => soreSpot.id),
    touches: ledger.touches,
    answers: ledger.answers,
    workWaiting: ledger.waiting.filter((entry) => entry.followUpId === item.id).length,
    now: context.now,
  });
  const ageDays = ageInDays(item.createdAt, context.now);
  const asking = placesAgentsMustAsk(mine, ledger.entries, context.settings);
  return {
    ...counts,
    cameBack: context.cameBack.counts[item.id] ?? 0,
    ...(context.cameBack.alerts ? { cameBackAlerts: context.cameBack.alerts[item.id] ?? 0 } : {}),
    ...(context.cameBack.alertLike.has(item.id) ? { cameBackAlertLike: true } : {}),
    id: item.id,
    createdAt: item.createdAt,
    titles: mine
      .filter((soreSpot) => soreSpot.audience === 'shared')
      .map((soreSpot) => soreSpot.incidentTitle),
    followUp: toWorkItemRef(item),
    world: context.world,
    ageDays,
    target: targetStatus(ageDays, targetOf(mine, context.settings)),
    owner: toPerson(item.assigneeAccountId, item.assigneeName),
    priorityName: item.priorityName,
    declined: item.declined,
    proposedOnly: mine.every((soreSpot) => soreSpot.state === 'proposed'),
    agentsMustAskIn: asking.length,
    agentsMustAskKinds: placeKindsOf(asking),
  };
}

function labelCheckLine(
  row: Unranked,
  rank: number,
  total: number,
  settings: EffectiveSettings,
): string | undefined {
  const scale = settings.priorityOrder;
  const disagrees = labelDisagrees({
    rank,
    total,
    priorityLevel: priorityLevel(row.priorityName, scale),
    scaleSize: scale.length,
  });
  return disagrees && row.priorityName
    ? `Ranks ${rank} of ${total}, though labelled ${row.priorityName}.`
    : undefined;
}

function rank(rows: readonly Unranked[], settings: EffectiveSettings): FollowUpPressure[] {
  const ranked = rankFollowUps(rows);
  const same = sameIncidentTitle(
    ranked.map((row) => ({ id: row.id, key: row.followUp.key, titles: row.titles })),
  );
  return ranked.map(({ id, createdAt: _createdAt, titles: _titles, ...row }, index) => ({
    ...row,
    ...(same.has(id) ? { sameIncidentTitleAs: same.get(id) } : {}),
    rank: index + 1,
    of: ranked.length,
    labelCheck: labelCheckLine(ranked[index] as Unranked, index + 1, ranked.length, settings),
  }));
}

/**
 * Who the book is read for. A screen or an agent tool reads it for the viewer: a follow-up
 * or a waiting work item the viewer may not open in Jira is left out before ranking, so no
 * key, title or owner reaches them. Background work (Jira's fields, the digest) reads it
 * for the app, and shows nobody anything.
 */
export type ReadFor = 'viewer' | 'app';

/** A sample world reads no site history: nothing came back. */
const NO_CAME_BACK: CameBack = { counts: {}, alertLike: new Set() };

/** Counts and ranks every unfinished follow-up of one world. */
export async function loadPressure(
  world: World,
  settings: EffectiveSettings,
  now = new Date(),
  readFor: ReadFor = 'app',
): Promise<PressureBook> {
  const soreSpots = await listSoreSpots({ world, states: ['open', 'proposed'] });
  const unfinished = (await loadFollowUps(soreSpots, settings)).filter(isUnfinished);
  const ledger = await readLedger(
    soreSpots.map((soreSpot) => soreSpot.id),
    world,
    now,
  );
  const { followUps, waiting, unchecked } =
    readFor === 'viewer'
      ? await visibleToViewer(unfinished, ledger.waiting)
      : { followUps: unfinished, waiting: ledger.waiting, unchecked: 0 };
  const perItem = groupBy(followUps, (followUp) => followUp.item.id);
  const cameBack = world === 'real' ? await readCameBack() : NO_CAME_BACK;
  const context = { settings, now, world, cameBack };
  const rows = [...perItem.values()].map((roles) => measure(roles, soreSpots, ledger, context));
  return { world, rows: rank(rows, settings), soreSpots, followUps, waiting, unchecked };
}

/** The two counts Sore Spot copies into Jira's fields. A finished follow-up has none. */
export function fieldCountsOf(
  book: PressureBook,
  followUpId: string,
): { runInto: number; workWaiting: number } | undefined {
  const row = book.rows.find((candidate) => candidate.followUp.id === followUpId);
  return row ? { runInto: row.runInto, workWaiting: row.workWaiting } : undefined;
}

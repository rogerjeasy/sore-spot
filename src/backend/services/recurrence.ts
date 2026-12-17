/**
 * Incidents that keep coming back (core/recurrence), measured on the site's own history at
 * each scan, and matched to the unfinished follow-up promised for them. Read as
 * the app, so an incident with a security level is left out: its title is never shown.
 */
import { cameBackSince, findRecurrences, normalizeTitle } from '../../core/recurrence';
import type { Recurrence, Sighting } from '../../core/recurrence';
import type { EffectiveSettings } from '../../shared/settings';
import type {
  RecurrenceFollowUp,
  RecurrenceItem,
  RecurrenceView,
} from '../../shared/views/recurrence';
import type { IssueFacts } from '../jira/issueFacts';
import { jqlList, searchIssues } from '../jira/issues';
import { SAMPLE_LABEL } from '../keys';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import type { SoreSpotWithState } from '../store/rows';
import { nowIso } from '../store/db';
import { readSettings, readSnapshot, writeSnapshot } from '../store/support/settings';
import type { FollowUp } from './followUps';
import { isUnfinished, loadFollowUps } from './followUps';
import { isLinkedNoise } from './linkedNoise';

const SNAPSHOT = 'recurrence';
const READ_LIMIT = 1000;
const SHOWN = 8;
const OTHERS_SHOWN = 5;

const toSighting = (issue: IssueFacts): Sighting | undefined =>
  issue.hasSecurityLevel || issue.labels.includes(SAMPLE_LABEL)
    ? undefined
    : { id: issue.id, key: issue.key, title: issue.title, occurredAt: issue.createdAt };

async function search(jql: string, settings: EffectiveSettings): Promise<IssueFacts[]> {
  try {
    return await searchIssues(jql, {
      as: 'app',
      limit: READ_LIMIT,
      siteFields: {
        affectedServices: settings.site.affectedServicesField,
        majorIncident: settings.site.majorIncidentField,
      },
    });
  } catch {
    // This site has no such work type. Nothing to read.
    return [];
  }
}

async function readSightings(
  searches: readonly string[],
  settings: EffectiveSettings,
): Promise<Sighting[]> {
  const found = new Map<string, Sighting>();
  for (const jql of searches) {
    for (const issue of await search(jql, settings)) {
      const sighting = toSighting(issue);
      if (sighting) found.set(sighting.id, sighting);
    }
  }
  return [...found.values()];
}

const oldestFirst = (a: FollowUp, b: FollowUp): number =>
  a.item.createdAt.localeCompare(b.item.createdAt);

/** Every unfinished follow-up of a sore spot whose incident is of this kind, oldest first. */
function followUpsOf(
  recurrence: Recurrence,
  soreSpots: readonly SoreSpotWithState[],
  unfinished: readonly FollowUp[],
): FollowUp[] {
  const ids = new Set(recurrence.sightings.map((sighting) => sighting.id));
  const matching = new Set(
    soreSpots
      .filter(
        (soreSpot) =>
          ids.has(soreSpot.incidentId) ||
          normalizeTitle(soreSpot.incidentTitle) === recurrence.titleKey,
      )
      .map((soreSpot) => soreSpot.id),
  );
  const found = unfinished.filter((followUp) => matching.has(followUp.soreSpotId));
  const once = new Map(found.map((followUp) => [followUp.item.id, followUp]));
  return [...once.values()].sort(oldestFirst);
}

const toShown = (recurrence: Recurrence, first: FollowUp): RecurrenceFollowUp => ({
  id: first.item.id,
  key: first.item.itemKey,
  title: first.item.title,
  openedAt: first.item.createdAt,
  cameBackSince: cameBackSince(recurrence, first.item.createdAt),
  soreSpotId: first.soreSpotId,
});

interface Matched {
  recurrence: Recurrence;
  followUps: FollowUp[];
}

/** Each unfinished follow-up of a kind is credited with the repeats since it was opened. */
function creditsOf(matched: readonly Matched[]): Record<string, number> {
  const credits: Record<string, number> = {};
  for (const { recurrence, followUps } of matched) {
    for (const followUp of followUps) {
      const id = followUp.item.id;
      credits[id] = (credits[id] ?? 0) + cameBackSince(recurrence, followUp.item.createdAt);
    }
  }
  return credits;
}

/** Follow-ups credited by a title group that may be one alert repeating. */
const alertLikeOf = (matched: readonly Matched[]): string[] => [
  ...new Set(
    matched
      .filter(({ recurrence }) => recurrence.alertLike)
      .flatMap(({ followUps }) => followUps.map((followUp) => followUp.item.id)),
  ),
];

/** Kinds with an unfinished follow-up lead; kinds without one are kept for a collapsed line. */
function shownItems(matched: readonly Matched[]): RecurrenceItem[] {
  const toItem = ({ recurrence, followUps }: Matched): RecurrenceItem => ({
    title: recurrence.title,
    count: recurrence.count,
    firstAt: recurrence.firstAt,
    lastAt: recurrence.lastAt,
    latestKey: recurrence.latestKey,
    alertLike: recurrence.alertLike,
    followUp: followUps[0] ? toShown(recurrence, followUps[0]) : undefined,
  });
  const withFollowUp = matched.filter((each) => each.followUps.length > 0);
  const without = matched.filter((each) => each.followUps.length === 0);
  return [...withFollowUp.slice(0, SHOWN), ...without.slice(0, OTHERS_SHOWN)].map(toItem);
}

/** Measures the site's recurring incidents and keeps the result for Start here and the board. */
export async function measureRecurrence(
  searches: readonly string[],
  settings: EffectiveSettings,
): Promise<void> {
  const sightings = await readSightings(searches, settings);
  const recurrences = findRecurrences(sightings);
  const soreSpots = (await listSoreSpots({ world: 'real' })).filter(
    (soreSpot) => soreSpot.audience === 'shared',
  );
  // An incident or an alert linked as work is not a promise, so it is never credited.
  const unfinished = (await loadFollowUps(soreSpots, settings)).filter(
    (followUp) => isUnfinished(followUp) && !isLinkedNoise(followUp.item, settings),
  );
  const matched = recurrences.map((recurrence) => ({
    recurrence,
    followUps: followUpsOf(recurrence, soreSpots, unfinished),
  }));
  const view: RecurrenceView = {
    readAt: nowIso(),
    scanned: sightings.length,
    kinds: recurrences.length,
    repeats: recurrences.reduce((sum, recurrence) => sum + recurrence.count - 1, 0),
    items: shownItems(matched),
    withoutFollowUp: matched.filter((each) => each.followUps.length === 0).length,
    byFollowUp: creditsOf(matched),
    alertLike: alertLikeOf(matched),
  };
  await writeSnapshot(SNAPSHOT, view);
}

/** The keys among these that the viewer may open in Jira, asked of Jira as the viewer. */
async function visibleToViewer(keys: readonly string[]): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const seen = await searchIssues(`key in (${jqlList(keys)})`, {
    as: 'user',
    limit: keys.length,
  }).catch(() => []);
  return new Set(seen.map((issue) => issue.key));
}

/**
 * The snapshot is measured as the app, so it is cut down to what this viewer may open: an
 * incident they cannot see is left out, and so is a follow-up they cannot see. Where a Jira
 * admin chose that new sore spots are limited, nothing is shown at all.
 */
export async function readRecurrence(): Promise<RecurrenceView | undefined> {
  const [view, settings] = await Promise.all([
    readSnapshot<RecurrenceView>(SNAPSHOT),
    readSettings(),
  ]);
  if (!view || settings.defaultAudience === 'limited') return undefined;
  const keys = view.items.flatMap((item) => [item.latestKey, item.followUp?.key ?? []].flat());
  const visible = await visibleToViewer([...new Set(keys)]);
  const items = view.items
    .filter((item) => visible.has(item.latestKey))
    .map((item) =>
      item.followUp && !visible.has(item.followUp.key) ? { ...item, followUp: undefined } : item,
    );
  const shownFollowUps = new Set(
    items.flatMap((item) => (item.followUp ? [item.followUp.id] : [])),
  );
  const byFollowUp = Object.fromEntries(
    Object.entries(view.byFollowUp).filter(([id]) => shownFollowUps.has(id)),
  );
  const alertLike = (view.alertLike ?? []).filter((id) => shownFollowUps.has(id));
  return { ...view, items, byFollowUp, alertLike };
}

export interface CameBack {
  /** Per follow-up, the incidents of its kind that came back since it opened. */
  counts: Record<string, number>;
  /** Follow-ups whose count may be one alert repeating. */
  alertLike: ReadonlySet<string>;
}

/** The came-back counts only, for ranking, which every viewer of the board already shares. */
export async function readCameBack(): Promise<CameBack> {
  const view = await readSnapshot<RecurrenceView>(SNAPSHOT);
  return { counts: view?.byFollowUp ?? {}, alertLike: new Set(view?.alertLike ?? []) };
}

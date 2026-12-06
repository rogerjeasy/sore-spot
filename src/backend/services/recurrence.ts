/**
 * Incidents that keep coming back (core/recurrence), measured on the site's own history at
 * each scan, and matched to the unfinished follow-up that would have stopped them. Read as
 * the app, so an incident with a security level is left out: its title is never shown.
 */
import { cameBackSince, findRecurrences, normalizeTitle } from '../../core/recurrence';
import type { Recurrence, Sighting } from '../../core/recurrence';
import type { EffectiveSettings } from '../../shared/settings';
import type { RecurrenceFollowUp, RecurrenceView } from '../../shared/views/recurrence';
import type { IssueFacts } from '../jira/issueFacts';
import { jqlList, searchIssues } from '../jira/issues';
import { SAMPLE_LABEL } from '../keys';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import type { SoreSpotWithState } from '../store/rows';
import { nowIso } from '../store/db';
import { readSettings, readSnapshot, writeSnapshot } from '../store/support/settings';
import type { FollowUp } from './followUps';
import { isUnfinished, loadFollowUps } from './followUps';

const SNAPSHOT = 'recurrence';
const READ_LIMIT = 1000;
const SHOWN = 8;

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

function followUpOf(
  recurrence: Recurrence,
  soreSpots: readonly SoreSpotWithState[],
  unfinished: readonly FollowUp[],
): RecurrenceFollowUp | undefined {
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
  const open = unfinished.filter((followUp) => matching.has(followUp.soreSpotId)).sort(oldestFirst);
  const first = open[0];
  if (!first) return undefined;
  return {
    id: first.item.id,
    key: first.item.itemKey,
    title: first.item.title,
    openedAt: first.item.createdAt,
    cameBackSince: cameBackSince(recurrence, first.item.createdAt),
    soreSpotId: first.soreSpotId,
  };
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
  const unfinished = (await loadFollowUps(soreSpots, settings)).filter(isUnfinished);
  const matched = recurrences.map((recurrence) => ({
    recurrence,
    followUp: followUpOf(recurrence, soreSpots, unfinished),
  }));
  const byFollowUp: Record<string, number> = {};
  for (const { followUp } of matched) {
    if (followUp) byFollowUp[followUp.id] = (byFollowUp[followUp.id] ?? 0) + followUp.cameBackSince;
  }
  const view: RecurrenceView = {
    readAt: nowIso(),
    scanned: sightings.length,
    kinds: recurrences.length,
    repeats: recurrences.reduce((sum, recurrence) => sum + recurrence.count - 1, 0),
    items: matched.slice(0, SHOWN).map(({ recurrence, followUp }) => ({
      title: recurrence.title,
      count: recurrence.count,
      firstAt: recurrence.firstAt,
      lastAt: recurrence.lastAt,
      latestKey: recurrence.latestKey,
      followUp,
    })),
    byFollowUp,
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
  return { ...view, items, byFollowUp };
}

/** The came-back counts only, for ranking, which every viewer of the board already shares. */
export async function readCameBack(): Promise<Record<string, number>> {
  const view = await readSnapshot<RecurrenceView>(SNAPSHOT);
  return view?.byFollowUp ?? {};
}

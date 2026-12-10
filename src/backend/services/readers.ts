/**
 * The audience rule for screens that list or open sore spots.
 * Nothing of an incident reaches a viewer Jira would not show it to: every sore spot, shared
 * or limited, is shown in full only when the viewer may open its incident, asked of Jira as
 * the viewer. A limited sore spot adds nothing to that: its audience is the incident's. Any
 * doubt means no, and the row takes its restricted form (which team to ask, nothing else).
 *
 * One search answers for many incidents, so a board of any size costs a few calls to Jira,
 * not one per row.
 */
import { searchIssues } from '../jira/issues';
import type { SoreSpotRow } from '../store/rows';

/** Ids per search: well inside JQL's length limit and one page of results each. */
export const IDS_PER_SEARCH = 50;
/** No screen asks about more incidents than this at once; past it, the rest are restricted. */
export const MAX_IDS = 500;

const NUMERIC_ID = /^\d+$/;

function chunks<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let start = 0; start < items.length; start += size)
    result.push(items.slice(start, start + size));
  return result;
}

/** The incidents among these that the viewer may open in Jira. A failed search grants none. */
export async function browsableIncidents(incidentIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set(incidentIds)].filter((id) => NUMERIC_ID.test(id)).slice(0, MAX_IDS);
  const searches = chunks(ids, IDS_PER_SEARCH).map(async (batch) => {
    try {
      const found = await searchIssues(`id in (${batch.join(', ')})`, {
        as: 'user',
        limit: batch.length,
      });
      return found.map((issue) => issue.id);
    } catch {
      return [];
    }
  });
  return new Set((await Promise.all(searches)).flat());
}

/**
 * The follow-ups and the waiting work this viewer may open in Jira. A waiting row needs
 * both: the work that waits and the follow-up it waits for. A failed search grants none.
 */
export async function visibleToViewer<
  F extends { item: { id: string } },
  W extends { workItemId: string; followUpId: string },
>(followUps: readonly F[], waiting: readonly W[]): Promise<{ followUps: F[]; waiting: W[] }> {
  const ids = [
    ...followUps.map((followUp) => followUp.item.id),
    ...waiting.flatMap((entry) => [entry.workItemId, entry.followUpId]),
  ];
  if (ids.length === 0) return { followUps: [], waiting: [] };
  const may = await browsableIncidents(ids);
  return {
    followUps: followUps.filter((followUp) => may.has(followUp.item.id)),
    waiting: waiting.filter((entry) => may.has(entry.workItemId) && may.has(entry.followUpId)),
  };
}

/** The ids of the sore spots this viewer may read. */
export async function readableIds(
  soreSpots: readonly Pick<SoreSpotRow, 'id' | 'incidentId'>[],
): Promise<Set<string>> {
  if (soreSpots.length === 0) return new Set();
  const browsable = await browsableIncidents(soreSpots.map((soreSpot) => soreSpot.incidentId));
  return new Set(
    soreSpots
      .filter((soreSpot) => browsable.has(soreSpot.incidentId))
      .map((soreSpot) => soreSpot.id),
  );
}

export async function mayRead(soreSpot: Pick<SoreSpotRow, 'id' | 'incidentId'>): Promise<boolean> {
  return (await readableIds([soreSpot])).has(soreSpot.id);
}

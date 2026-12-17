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
import { chunks } from '../jobs/budget';
import type { SoreSpotRow } from '../store/rows';

/** Ids per search: well inside JQL's length limit and one page of results each. */
export const IDS_PER_SEARCH = 50;
/** Searches asked of Jira at once, page after page, so a large board stays inside a call's time. */
const SEARCHES_AT_ONCE = 10;
/**
 * No screen asks about more incidents than this at once: a hundred searches. Past it, the rest
 * are restricted or left out, and the count of them is said (see visibleToViewer).
 */
export const MAX_IDS = 5_000;

const NUMERIC_ID = /^\d+$/;

async function searchBatch(batch: readonly string[]): Promise<string[]> {
  try {
    const found = await searchIssues(`id in (${batch.join(', ')})`, {
      as: 'user',
      limit: batch.length,
    });
    return found.map((issue) => issue.id);
  } catch {
    return [];
  }
}

/** The work items among these the viewer may open, and how many were past the limit. */
async function browsableWithin(
  issueIds: readonly string[],
): Promise<{ browsable: Set<string>; unchecked: number }> {
  const all = [...new Set(issueIds)].filter((id) => NUMERIC_ID.test(id));
  const ids = all.slice(0, MAX_IDS);
  const browsable = new Set<string>();
  for (const page of chunks(chunks(ids, IDS_PER_SEARCH), SEARCHES_AT_ONCE)) {
    const found = await Promise.all(page.map(searchBatch));
    for (const id of found.flat()) browsable.add(id);
  }
  return { browsable, unchecked: all.length - ids.length };
}

/** The incidents among these that the viewer may open in Jira. A failed search grants none. */
export async function browsableIncidents(incidentIds: readonly string[]): Promise<Set<string>> {
  return (await browsableWithin(incidentIds)).browsable;
}

/**
 * The follow-ups and the waiting work this viewer may open in Jira. A waiting row needs
 * both: the work that waits and the follow-up it waits for. A failed search grants none.
 * `unchecked` counts the work items past the limit, never asked about, so left out.
 */
export async function visibleToViewer<
  F extends { item: { id: string } },
  W extends { workItemId: string; followUpId: string },
>(
  followUps: readonly F[],
  waiting: readonly W[],
): Promise<{ followUps: F[]; waiting: W[]; unchecked: number }> {
  const ids = [
    ...followUps.map((followUp) => followUp.item.id),
    ...waiting.flatMap((entry) => [entry.workItemId, entry.followUpId]),
  ];
  if (ids.length === 0) return { followUps: [], waiting: [], unchecked: 0 };
  const { browsable: may, unchecked } = await browsableWithin(ids);
  return {
    followUps: followUps.filter((followUp) => may.has(followUp.item.id)),
    waiting: waiting.filter((entry) => may.has(entry.workItemId) && may.has(entry.followUpId)),
    unchecked,
  };
}

/**
 * The rows of the waiting list this viewer may see: both the work that waited and the
 * follow-up it waited for open to them in Jira. Every panel that names waiting work, or work
 * told to go ahead, passes through this one gate. A failed search grants none.
 */
export async function visibleWaiting<W extends { workItemId: string; followUpId: string }>(
  rows: readonly W[],
): Promise<W[]> {
  if (rows.length === 0) return [];
  return (await visibleToViewer([], rows)).waiting;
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

/** Small conversions from stored rows to what a view may show. */
import type { PersonRef, RelatedIncident, WorkItemRef } from '../../shared/views/card';
import type { SoreSpotRow, WaitingEntryRow, WorkItemRow } from '../store/rows';

export const toWorkItemRef = (item: WorkItemRow): WorkItemRef => ({
  id: item.id,
  key: item.itemKey,
  title: item.title,
});

/** The work item a waiting entry is about. */
export const toWaitingRef = (entry: WaitingEntryRow): WorkItemRef => ({
  id: entry.workItemId,
  key: entry.workItemKey,
  title: entry.workItemTitle,
});

export const toPerson = (accountId?: string, name?: string): PersonRef | undefined =>
  accountId || name ? { accountId, name } : undefined;

export const toIncidentRef = (soreSpot: SoreSpotRow): WorkItemRef & { occurredAt: string } => ({
  id: soreSpot.incidentId,
  key: soreSpot.incidentKey,
  title: soreSpot.incidentTitle,
  occurredAt: soreSpot.occurredAt,
});

export const toRelatedIncident = (soreSpot: SoreSpotRow): RelatedIncident => ({
  key: soreSpot.incidentKey,
  title: soreSpot.incidentTitle,
  occurredAt: soreSpot.occurredAt,
});

/** Groups rows by a key. */
export function groupBy<T>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) groups.set(keyOf(row), [...(groups.get(keyOf(row)) ?? []), row]);
  return groups;
}

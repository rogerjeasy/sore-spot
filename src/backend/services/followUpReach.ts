/**
 * Which sore spots a follow-up's deployment evidence moves, and who may give it. Evidence is
 * kept per work item: it counts wherever the work item is a follow-up, and before a sore spot's
 * review wherever it is a possible one (services/followUps.ts). Recording a deployment by hand,
 * or confirming one live, therefore needs the right to edit every one of those incidents.
 */
import { canEdit } from '../jira/viewerReader';
import type { WorkRoleRow } from '../store/rows';

/** A role through which this work item's deployment can heal a sore spot. */
export const healsThrough = (role: Pick<WorkRoleRow, 'role'>): boolean =>
  role.role === 'follow_up' || role.role === 'possible';

/** The viewer may edit every one of these incidents, and there is at least one. */
export async function mayEditEvery(
  soreSpots: ReadonlyArray<{ incidentId: string }>,
): Promise<boolean> {
  const rights = await Promise.all(soreSpots.map((soreSpot) => canEdit(soreSpot.incidentId)));
  return rights.length > 0 && rights.every(Boolean);
}

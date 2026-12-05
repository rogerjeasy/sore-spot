/**
 * The mark on the proof (architecture, section 7.3): the test or check that shows a cure
 * works keeps a quiet note on its work item, also after healing, so nobody removes it
 * without knowing what it guards.
 */
import type { ProofNote } from '../../shared/views/panel';
import { findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { readableIds } from './readers';

export async function proofsOf(issueId: string): Promise<ProofNote[]> {
  const roles = (await listRolesOfWorkItems([issueId])).filter(
    (role) => role.role === 'proof' && role.status === 'approved',
  );
  if (roles.length === 0) return [];
  const soreSpots = await findSoreSpots([...new Set(roles.map((role) => role.soreSpotId))]);
  // A limited sore spot's incident is named only to people who may read it.
  const readable = await readableIds(soreSpots);
  return soreSpots
    .filter((soreSpot) => readable.has(soreSpot.id))
    .map((soreSpot) => ({
      soreSpotId: soreSpot.id,
      incident: {
        id: soreSpot.incidentId,
        key: soreSpot.incidentKey,
        title: soreSpot.incidentTitle,
      },
      state: soreSpot.state,
    }));
}

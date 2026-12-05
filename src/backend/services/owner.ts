/** Who may decide about a sore spot: whoever may edit its incident, checked on every request. */
import { canEdit } from '../jira/viewerReader';
import { findSoreSpot } from '../store/catalogue/soreSpots';
import type { SoreSpotWithState } from '../store/rows';
import { UserError } from './workItems';

export async function requireOwner(soreSpotId: string): Promise<SoreSpotWithState> {
  const soreSpot = await findSoreSpot(soreSpotId);
  if (!soreSpot) throw new UserError('This sore spot no longer exists.');
  // Rights are checked on every request. Whoever may edit the incident may decide.
  if (!(await canEdit(soreSpot.incidentId))) {
    throw new UserError('Reviewing a sore spot needs the right to edit its incident.');
  }
  return soreSpot;
}

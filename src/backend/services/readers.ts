/**
 * The audience rule for screens that list or open sore spots.
 * A shared sore spot is for everyone. A limited one is read only by people Jira lets
 * read its incident, asked as the viewer. Any doubt means no.
 */
import { isInAudience, needsAccessCheck } from '../../core/audience';
import { incidentAccess } from '../jira/viewerReader';
import type { SoreSpotRow } from '../store/rows';

export async function mayRead(soreSpot: SoreSpotRow): Promise<boolean> {
  if (!needsAccessCheck(soreSpot.audience)) return true;
  return isInAudience(soreSpot.audience, await incidentAccess(soreSpot.incidentId));
}

/** The ids of the sore spots this viewer may read. */
export async function readableIds(soreSpots: readonly SoreSpotRow[]): Promise<Set<string>> {
  const answers = await Promise.all(soreSpots.map(mayRead));
  return new Set(soreSpots.filter((_, index) => answers[index]).map((soreSpot) => soreSpot.id));
}

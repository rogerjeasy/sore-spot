/**
 * The board's "Since install" counts for this site's own records: read from the deployment
 * evidence, the sore spots' states and the waiting list. Counts only: nothing is named.
 */
import type { SinceInstall } from '../../core/sinceInstall';
import { sinceInstall } from '../../core/sinceInstall';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { firstDeployedSince } from '../store/ledger/evidence';
import { listReleasedSince } from '../store/ledger/waiting';
import type { SoreSpotWithState } from '../store/rows';

/** The earliest incident a work item is a follow-up of, if any. */
function incidentAtOf(
  workItemId: string,
  roles: Awaited<ReturnType<typeof listRolesOfWorkItems>>,
  occurredAt: ReadonlyMap<string, string>,
): string | undefined {
  const days = roles
    .filter((role) => role.workItemId === workItemId && role.role === 'follow_up')
    .flatMap((role) => occurredAt.get(role.soreSpotId) ?? []);
  return days.sort()[0];
}

export async function readSinceInstall(
  installedAt: string,
  soreSpots: readonly SoreSpotWithState[],
): Promise<SinceInstall> {
  const [deployed, released] = await Promise.all([
    firstDeployedSince('real', installedAt),
    listReleasedSince('real', installedAt),
  ]);
  const roles = await listRolesOfWorkItems(deployed.map((row) => row.workItemId));
  const followUpIds = new Set(
    roles.filter((role) => role.role === 'follow_up').map((role) => role.workItemId),
  );
  const occurredAt = new Map(soreSpots.map((soreSpot) => [soreSpot.id, soreSpot.occurredAt]));
  // A sore spot healed by reading deployments made before the install is not counted: only
  // one whose follow-up reached production since.
  const shippedSpots = new Set(
    roles.filter((role) => role.role === 'follow_up').map((role) => role.soreSpotId),
  );
  return sinceInstall({
    installedAt,
    shipped: deployed
      .filter((row) => followUpIds.has(row.workItemId))
      .map((row) => ({
        followUpId: row.workItemId,
        incidentAt: incidentAtOf(row.workItemId, roles, occurredAt),
        deployedAt: row.at,
      })),
    healedAt: soreSpots
      .filter((soreSpot) => soreSpot.state === 'healed' && shippedSpots.has(soreSpot.id))
      .map((soreSpot) => soreSpot.stateAt),
    released,
  });
}

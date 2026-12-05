/**
 * The daily sweep: the pass that puts right whatever an event missed. It examines the
 * site again, re-evaluates every sore spot from fresh records, retries Jira writes that
 * failed, and refreshes the copies Sore Spot keeps in Jira (fields and marks).
 */
import { detectSite } from '../jira/site';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOf } from '../store/catalogue/workItems';
import { listWaiting } from '../store/ledger/waiting';
import { readSettings, readSiteState, writeSiteState } from '../store/support/settings';
import { retryPendingEffects } from '../writer/effects';
import { refreshAllPressureFields } from './fields';
import { settleSoreSpots } from './lifecycle';
import { refreshMarks } from './marks';

/** Examines the site again, keeping the day Sore Spot was installed. */
export async function refreshSite(): Promise<void> {
  const previous = await readSiteState();
  await writeSiteState(await detectSite(previous));
}

/** Every work item that should carry the panel's flag. */
async function markedIssueIds(): Promise<string[]> {
  const soreSpots = await listSoreSpots();
  const [roles, real, sample] = await Promise.all([
    listRolesOf(soreSpots.map((soreSpot) => soreSpot.id)),
    listWaiting('real'),
    listWaiting('sample'),
  ]);
  return [
    ...new Set([
      ...soreSpots.map((soreSpot) => soreSpot.incidentId),
      ...roles.map((role) => role.workItemId),
      ...[...real, ...sample].map((entry) => entry.workItemId),
    ]),
  ];
}

export async function sweep(): Promise<void> {
  await refreshSite();
  const settings = await readSettings();
  const living = await listSoreSpots({ states: ['open', 'proposed', 'accepted'] });
  await settleSoreSpots(
    living.map((soreSpot) => soreSpot.id),
    { cause: 'lifecycle', settings },
  );
  await retryPendingEffects();
  await refreshAllPressureFields();
  await refreshMarks(await markedIssueIds());
}

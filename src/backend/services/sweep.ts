/**
 * The daily sweep: the pass that puts right whatever an event missed. It examines the
 * site again, re-evaluates every living sore spot and the recently healed ones from fresh
 * records, retries Jira writes that failed, and refreshes the copies Sore Spot keeps in
 * Jira (fields and marks).
 */
import { detectSite } from '../jira/site';
import { listSoreSpots } from '../store/catalogue/soreSpots';
import { findWorkItems, listRolesOf } from '../store/catalogue/workItems';
import { listWaiting } from '../store/ledger/waiting';
import { readSettings, readSiteState, writeSiteState } from '../store/support/settings';
import { retryPendingEffects } from '../writer/effects';
import { backfillIfJustFound } from './fieldLookup';
import { refreshAllPressureFields } from './fields';
import { settleSoreSpots } from './lifecycle';
import { refreshMarks } from './marks';
import { healedToRecheck } from './sweepScope';

/**
 * Examines the site again, keeping the day Sore Spot was installed. A look that finds the
 * two pressure fields for the first time writes every follow-up's values.
 */
export async function refreshSite(): Promise<void> {
  const previous = await readSiteState();
  const next = await detectSite(previous);
  await writeSiteState(next);
  if (previous) await backfillIfJustFound(previous, next);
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

/**
 * Healed sore spots worth a fresh look: a missed Jira event (a follow-up reopened) still
 * reopens them. Bounded by sweepScope: recent healings, and older ones whose records moved.
 * The sample world's healings are part of its story, and no Jira event of theirs is missed.
 */
async function healedWorthALook(): Promise<string[]> {
  const healed = await listSoreSpots({ world: 'real', states: ['healed'] });
  if (healed.length === 0) return [];
  const roles = await listRolesOf(healed.map((soreSpot) => soreSpot.id));
  const followUps = roles.filter((role) => role.role === 'follow_up');
  const items = await findWorkItems([...new Set(followUps.map((role) => role.workItemId))]);
  return healedToRecheck(healed, roles, items, new Date());
}

export async function sweep(): Promise<void> {
  await refreshSite();
  const settings = await readSettings();
  const living = await listSoreSpots({ states: ['open', 'proposed', 'accepted'] });
  await settleSoreSpots([...living.map((soreSpot) => soreSpot.id), ...(await healedWorthALook())], {
    cause: 'lifecycle',
    settings,
  });
  await retryPendingEffects();
  await refreshAllPressureFields();
  await refreshMarks(await markedIssueIds());
}

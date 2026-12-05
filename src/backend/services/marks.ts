/**
 * The mark: a work item property that lets the panel appear only where it applies.
 * It controls whether the panel is drawn and nothing else. No decision reads it, and the
 * sweep restores it if someone changes it (architecture, section 10.4).
 */
import { serviceKey } from '../../core/paths';
import { isSilent } from '../../shared/domain';
import { readRecord } from '../jira/recordReader';
import { setMark } from '../jira/writes';
import { candidateEntries } from '../store/catalogue/footprint';
import { findSoreSpotByIncident, findSoreSpots } from '../store/catalogue/soreSpots';
import { listRolesOfWorkItems } from '../store/catalogue/workItems';
import { touchesOfChange } from '../store/ledger/touches';
import { listWaitingOf } from '../store/ledger/waiting';
import { readSettings } from '../store/support/settings';
import { changeKeyOf } from './changes';

/** The work item names a service that carries a sore spot which still speaks. */
async function namesSoreService(issueId: string): Promise<boolean> {
  const settings = await readSettings();
  const record = await readRecord(issueId, settings);
  if (!record || record.statusCategory === 'done' || record.services.length === 0) return false;
  const entries = await candidateEntries([], record.services.map(serviceKey));
  const soreSpots = await findSoreSpots([...new Set(entries.map((entry) => entry.soreSpotId))]);
  return soreSpots.some((soreSpot) => !isSilent(soreSpot.state));
}

/** Everything Sore Spot knows that makes a work item worth a panel. */
async function rolesOf(issueId: string): Promise<string[]> {
  const [incident, roles, waiting, touches, planned] = await Promise.all([
    findSoreSpotByIncident(issueId),
    listRolesOfWorkItems([issueId]),
    listWaitingOf(issueId),
    touchesOfChange(changeKeyOf(issueId)),
    namesSoreService(issueId),
  ]);
  const found = new Set<string>(roles.map((role) => role.role));
  if (incident) found.add('incident');
  if (waiting.length > 0) found.add('waiting');
  if (touches.length > 0) found.add('touched');
  if (planned) found.add('planned');
  found.delete('other');
  return [...found].sort();
}

export async function refreshMarks(issueIds: readonly string[]): Promise<void> {
  for (const issueId of issueIds) {
    try {
      await setMark(issueId, await rolesOf(issueId));
    } catch {
      // The mark is only a signal for the panel. A failure here changes no decision.
      console.warn(`mark could not be written: ${issueId}`);
    }
  }
}

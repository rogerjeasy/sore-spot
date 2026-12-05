/**
 * Intake: what Sore Spot does when Jira says a work item changed. Events only say that
 * something happened. Every fact is then read from Jira itself, as the app.
 */
import { isIncident } from '../../core/records';
import { readRecord } from '../jira/recordReader';
import { enqueue } from '../jobs/queue';
import { findSoreSpotByIncident } from '../store/catalogue/soreSpots';
import { findWorkItem, saveWorkItem } from '../store/catalogue/workItems';
import { readSettings } from '../store/support/settings';
import { formSoreSpot } from './formation';
import { settleForWorkItem } from './lifecycle';
import { refreshMarks } from './marks';
import { endWaitingIfOver } from './waitingEnds';
import { refreshedRow } from './workItems';

/** Refreshes Sore Spot's copy of a work item it already follows, and what that may heal. */
async function refreshKnown(issueId: string): Promise<void> {
  const known = await findWorkItem(issueId);
  if (!known) return;
  const settings = await readSettings();
  const record = await readRecord(issueId, settings);
  if (!record) return;
  await saveWorkItem(refreshedRow(record, settings, known));
  await settleForWorkItem(issueId, 'lifecycle');
  await enqueue({ type: 'fields', followUpIds: [issueId] });
}

export async function intake(issueId: string): Promise<void> {
  const settings = await readSettings();
  const record = await readRecord(issueId, settings);
  // Work that waited and has now ended, or was deleted, leaves the waiting list.
  await endWaitingIfOver(issueId, record);
  if (!record) return;
  const known = await findSoreSpotByIncident(issueId);
  // A resolved incident proposes a sore spot at once; a known one picks up new linked work.
  if (known || isIncident(record, settings))
    await formSoreSpot(issueId, { origin: 'event', settings });
  await refreshKnown(issueId);
  await refreshMarks([issueId]);
}

/**
 * The queue consumer. Everything that changes Jira, and everything that may take long,
 * arrives here as a job. Jobs are delivered at least once, so each is safe to run twice.
 */
import { setClock } from '../clock';
import type { Job, JobType } from '../jobs/queue';
import { loadSampleWorld, removeSampleWorld } from '../sample/loader';
import { noteAgentAssignee } from '../services/agentNote';
import { sendWeeklyDigest } from '../services/digest';
import { runDraft } from '../services/drafter';
import { refreshAllPressureFields, refreshPressureFields } from '../services/fields';
import { formSoreSpot } from '../services/formation';
import { lookNow, settleHandedOn, watchRollbacks } from '../services/pulse';
import { intake } from '../services/intake';
import { refreshMarks } from '../services/marks';
import { makeOwnIncident, removeOwnIncident } from '../services/ownIncident';
import { runScan } from '../services/siteScan';
import { sweep } from '../services/sweep';
import { ensureSchema } from '../store/schema/migrate';
import { runEffect } from '../writer/effects';
import { install } from './setup';

type Runner<T extends JobType> = (job: Extract<Job, { type: T }>) => Promise<unknown>;

const RUNNERS: { [T in JobType]: Runner<T> } = {
  migrate: () => install(),
  form: (job) => formSoreSpot(job.incidentId, { origin: 'event' }),
  refresh: (job) => intake(job.workItemId),
  effect: (job) => runEffect(job.effectId),
  scan: (job) => runScan(job.scanId, job.from),
  fields: (job) => refreshPressureFields(job.followUpIds, job.attempt),
  fields_all: () => refreshAllPressureFields(),
  mark: (job) => refreshMarks(job.issueIds),
  sample_load: (job) => loadSampleWorld(job.by, job.world),
  sample_remove: (job) => removeSampleWorld(job.deleteRecords),
  own_incident: (job) => makeOwnIncident(job.form, job.by),
  own_incident_remove: () => removeOwnIncident(),
  sweep: (job) => sweep(job.after),
  agent_assigned: (job) => noteAgentAssignee(job.workItemId, job.accountId),
  digest: () => sendWeeklyDigest(),
  draft: (job) => runDraft(job.draftId),
  look_now: (job) => lookNow(job.workItemId),
  settle: (job) => settleHandedOn(job),
  pulse_rollbacks: () => watchRollbacks(),
};

interface QueueEvent {
  body: Job;
}

export async function consumer(event: QueueEvent): Promise<void> {
  const job = event.body;
  const runner = RUNNERS[job.type] as Runner<typeof job.type> | undefined;
  if (!runner) return;
  try {
    if (job.type !== 'migrate') {
      await ensureSchema();
      await setClock();
    }
    await runner(job);
  } catch (error) {
    // A failed job is not retried blindly: the daily sweep repairs what it left undone.
    console.error(`job ${job.type} failed`, error instanceof Error ? error.message : error);
  }
}

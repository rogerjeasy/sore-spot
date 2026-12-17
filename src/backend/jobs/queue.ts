/**
 * The job queue. Everything that changes Jira, and everything that may take long,
 * runs from here. Queued work is delivered at least once, so every job is safe to run twice.
 */
import { Queue } from '@forge/events';
import { JOB_QUEUE } from '../keys';
import type { SampleWorldId } from '../../shared/views/start';
import type { Requester } from '../requester';

export interface OwnIncidentForm {
  whatBroke: string;
  promised: string;
  service: string;
  projectId: string;
}

export type Job =
  | { type: 'migrate' }
  /** Form or refresh the sore spot of one incident. */
  | { type: 'form'; incidentId: string }
  /** A known work item changed: refresh its copy and re-evaluate what it would heal. */
  | { type: 'refresh'; workItemId: string }
  | { type: 'effect'; effectId: string }
  /** Read the site's incidents. A long read goes on in a new job from `from`. */
  | { type: 'scan'; scanId: string; from?: number }
  /**
   * Refresh the two pressure fields of these follow-ups. While Jira has not yet made the
   * fields, the job comes back later; `attempt` counts how often it has.
   */
  | { type: 'fields'; followUpIds: string[]; attempt?: number }
  /** Refresh the two pressure fields of every follow-up: the fields were just found. */
  | { type: 'fields_all' }
  /** Set or clear the flag that lets the panel appear on these work items. */
  | { type: 'mark'; issueIds: string[] }
  | { type: 'sample_load'; by: Requester; world?: SampleWorldId }
  | { type: 'sample_remove'; deleteRecords: boolean }
  | { type: 'own_incident'; form: OwnIncidentForm; by: Requester }
  | { type: 'own_incident_remove' }
  /** The daily sweep; a long one goes on in a new job after the last sore spot it evaluated. */
  | { type: 'sweep'; after?: string }
  /** A work item was assigned to this account: if it is an agent, leave it the note. */
  | { type: 'agent_assigned'; workItemId: string; accountId: string }
  | { type: 'digest' }
  /** One call to Forge's model, for a draft the owner asked for. */
  | { type: 'draft'; draftId: string }
  | { type: 'look_now'; workItemId: string }
  /**
   * What a pulse found and had no time left to evaluate: these follow-ups, or these sore spots,
   * for this cause. The pulse runs in 120 seconds; the queue has 900.
   */
  | {
      type: 'settle';
      cause: 'lifecycle' | 'rollback';
      workItemIds?: string[];
      soreSpotIds?: string[];
    }
  /** The pulse's watch for rollbacks, when the pulse had no time left for it. */
  | { type: 'pulse_rollbacks' };

export type JobType = Job['type'];

const queue = new Queue({ key: JOB_QUEUE });

export async function enqueue(job: Job, delayInSeconds = 0): Promise<void> {
  await queue.push({ body: { ...job }, delayInSeconds });
}

export async function enqueueAll(jobs: readonly Job[]): Promise<void> {
  if (jobs.length === 0) return;
  await queue.push(jobs.map((job) => ({ body: { ...job } })));
}

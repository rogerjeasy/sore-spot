/**
 * The state of the two things "Start here" can build: the sample world, and the visitor's
 * own incident. Both are built by a job, so the screen reads their state from here.
 */
import { kvs } from '@forge/kvs';
import type { DemoKind, DemoStatus } from '../../shared/views/start';
import { JiraError } from '../jira/client';

const keyOf = (kind: DemoKind): string => `demo:${kind}`;
const ABSENT: DemoStatus = { state: 'absent' };
/** A job that has said nothing for this long has failed without saying so. */
const STALE_MS = 16 * 60 * 1000;

export async function readDemoStatus(kind: DemoKind): Promise<DemoStatus> {
  const status = (await kvs.get<DemoStatus>(keyOf(kind))) ?? ABSENT;
  const busy = status.state === 'loading' || status.state === 'removing';
  const stale = busy && Date.now() - new Date(status.since ?? 0).getTime() > STALE_MS;
  return stale
    ? { ...status, state: 'failed', message: 'This took too long and was stopped. Try again.' }
    : status;
}

export const writeDemoStatus = (kind: DemoKind, status: DemoStatus): Promise<void> =>
  kvs.set(keyOf(kind), { ...status, since: new Date().toISOString() });

/** What the screen says about a failure. Jira's own reply stays in the log. */
export function describeFailure(error: unknown): string {
  if (error instanceof JiraError) {
    return `Jira refused a request Sore Spot needs (status ${error.status}). What was started has been removed. Try again.`;
  }
  return error instanceof Error ? error.message : String(error);
}
